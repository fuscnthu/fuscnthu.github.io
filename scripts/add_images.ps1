# 把圖片縮小、去掉拍攝資訊後放進 圖庫/，原圖不動。
# 平常點兩下「加圖到圖庫.cmd」開視窗用；加上 -Files 可以不開視窗直接處理
param([string[]]$Files, [string]$Collection = '')

Add-Type -AssemblyName System.Windows.Forms, System.Drawing, PresentationCore, WindowsBase
Add-Type -TypeDefinition @'
public static class Pixels {
    // 只要有一點透明就算
    public static bool HasTransparency(byte[] bgra) {
        for (int i = 3; i < bgra.Length; i += 4) if (bgra[i] < 255) return true;
        return false;
    }
}
'@

$Root = Split-Path $PSScriptRoot -Parent
$Gallery = Join-Path $Root '圖庫'
$MetadataFile = Join-Path $Root 'metadata.json'
$MaxSide = 1600
$Utf8 = New-Object System.Text.UTF8Encoding $false

function Get-CollectionNames {
    $names = @()
    if (Test-Path -LiteralPath $MetadataFile) {
        # 分兩步：PowerShell 5.1 會把整個 JSON 陣列當成一個物件傳進管線
        $entries = [IO.File]::ReadAllText($MetadataFile) | ConvertFrom-Json
        $names += $entries | ForEach-Object { $_.collections }
    }
    if (Test-Path -LiteralPath $Gallery) { $names += (Get-ChildItem -LiteralPath $Gallery -Directory).Name }
    $names | Where-Object { $_ } | Sort-Object -Unique
}

# 手機照片的方向記在拍攝資訊裡，去掉之前要先轉正
function Get-Orientation($frame) {
    foreach ($query in '/app1/ifd/{ushort=274}', '/ifd/{ushort=274}') {
        try {
            $value = $frame.Metadata.GetQuery($query)
            if ($value) { return [int]$value }
        } catch { }
    }
    1
}

function Get-FreePath([string]$folder, [string]$name, [string]$extension) {
    $path = Join-Path $folder ($name + $extension)
    for ($i = 2; Test-Path -LiteralPath $path; $i++) { $path = Join-Path $folder "$name-$i$extension" }
    $path
}

function Convert-Image([string]$source, [string]$folder) {
    $name = [IO.Path]::GetFileNameWithoutExtension($source)
    # 動圖重存會不動，所以照原樣複製
    if ([IO.Path]::GetExtension($source) -eq '.gif') {
        $target = Get-FreePath $folder $name '.gif'
        Copy-Item -LiteralPath $source -Destination $target
        return $target
    }

    $stream = [IO.File]::OpenRead($source)
    try {
        $decoder = [Windows.Media.Imaging.BitmapDecoder]::Create($stream, 'None', 'OnLoad')
        $frame = $decoder.Frames[0]
    } finally { $stream.Dispose() }

    $transform = New-Object Windows.Media.TransformGroup
    $scale = [Math]::Min([double]1, $MaxSide / [Math]::Max($frame.PixelWidth, $frame.PixelHeight))
    $transform.Children.Add((New-Object Windows.Media.ScaleTransform $scale, $scale))
    $orientation = Get-Orientation $frame
    if ($orientation -in 2, 4, 5, 7) { $transform.Children.Add((New-Object Windows.Media.ScaleTransform -1, 1)) }
    $angle = switch ($orientation) { 3 { 180 } 4 { 180 } 5 { 270 } 6 { 90 } 7 { 90 } 8 { 270 } default { 0 } }
    if ($angle) { $transform.Children.Add((New-Object Windows.Media.RotateTransform $angle)) }
    $image = New-Object Windows.Media.Imaging.TransformedBitmap $frame, $transform

    $bgra = New-Object Windows.Media.Imaging.FormatConvertedBitmap $image, ([Windows.Media.PixelFormats]::Bgra32), $null, 0
    $pixels = New-Object byte[] ($bgra.PixelWidth * $bgra.PixelHeight * 4)
    $bgra.CopyPixels($pixels, $bgra.PixelWidth * 4, 0)
    if ([Pixels]::HasTransparency($pixels)) {
        $encoder = New-Object Windows.Media.Imaging.PngBitmapEncoder
        $extension = '.png'
        $output = $bgra
    } else {
        $encoder = New-Object Windows.Media.Imaging.JpegBitmapEncoder
        $encoder.QualityLevel = 90
        $extension = '.jpg'
        $output = New-Object Windows.Media.Imaging.FormatConvertedBitmap $image, ([Windows.Media.PixelFormats]::Bgr24), $null, 0
    }
    # 只寫入像素與色彩描述檔；拍攝地點、時間、相機等資訊都不帶過去
    $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($output, $null, $null, $frame.ColorContexts))
    $target = Get-FreePath $folder $name $extension
    $file = [IO.File]::Create($target)
    try { $encoder.Save($file) } finally { $file.Dispose() }
    $target
}

# 先寫進 metadata.json，本機預覽才看得到；推送後 GitHub 會自己重新產生
function Add-Metadata([string]$path, [string]$collection) {
    if (-not (Test-Path -LiteralPath $MetadataFile)) { return }
    $relative = $path.Substring($Root.Length + 1).Replace('\', '/')
    $quote = { param($text) '"' + $text.Replace('\', '\\').Replace('"', '\"') + '"' }
    $collections = if ($collection) { '[' + (& $quote $collection) + ']' } else { '[]' }
    $entry = '    { "path": ' + (& $quote $relative) + ', "type": "image", "tags": ["圖片"], "description": "", "date": "", "collections": ' + $collections + ' }'
    $json = [IO.File]::ReadAllText($MetadataFile).TrimEnd()
    if (-not $json.EndsWith(']')) { throw 'metadata.json 格式不對，沒有寫入清單' }
    $body = $json.Substring(0, $json.Length - 1).TrimEnd()
    $comma = if ($body.EndsWith('[')) { '' } else { ',' }
    [IO.File]::WriteAllText($MetadataFile, "$body$comma`n$entry`n]", $Utf8)
}

function Import-Images([string[]]$paths, [string]$collection) {
    $collection = $collection.Trim()
    if ($collection.IndexOfAny([IO.Path]::GetInvalidFileNameChars()) -ge 0 -or $collection -match '^\.+$') {
        return "故事集名稱不能有這些符號：\ / : * ? "" < > |"
    }
    $folder = if ($collection) { Join-Path $Gallery $collection } else { $Gallery }
    [void][IO.Directory]::CreateDirectory($folder)
    foreach ($path in $paths) {
        $items = if (Test-Path -LiteralPath $path -PathType Container) { Get-ChildItem -LiteralPath $path -File } else { Get-Item -LiteralPath $path }
        foreach ($item in $items) {
            if ($item.Extension -notmatch '^\.(jpe?g|png|gif|bmp|webp|heic|tiff?)$') { "略過（不是圖片）：$($item.Name)"; continue }
            try {
                $target = Convert-Image $item.FullName $folder
                Add-Metadata $target $collection
                '完成：{0}（{1:N0} KB → {2:N0} KB）' -f (Split-Path $target -Leaf), ($item.Length / 1KB), ((Get-Item -LiteralPath $target).Length / 1KB)
            } catch {
                "失敗：$($item.Name)（打不開，可能檔案壞了，或 Windows 沒有這種格式的解碼器）"
            }
        }
    }
}

if ($Files) { Import-Images $Files $Collection; return }

# ---------- 視窗 ----------
# 描述和繪師記在 metadata.json，讀寫交給 image_notes.py（存成暫存檔傳，中文才不會亂掉）
$Notes = Join-Path $PSScriptRoot 'image_notes.py'
$Temp = Join-Path ([IO.Path]::GetTempPath()) 'image_notes.json'
function Get-Images {
    & py -3 -B -X utf8 $Notes list $Temp | Out-Null
    if (-not (Test-Path -LiteralPath $Temp)) { return @() }
    $all = [IO.File]::ReadAllText($Temp, $Utf8) | ConvertFrom-Json
    @($all)
}
function Save-Images($changes) {
    [IO.File]::WriteAllText($Temp, (ConvertTo-Json @($changes) -Compress), $Utf8)
    & py -3 -B -X utf8 $Notes set $Temp | Out-Null
}

[Windows.Forms.Application]::EnableVisualStyles()
$green = [Drawing.Color]::FromArgb(220, 236, 220)
$paper = [Drawing.Color]::FromArgb(247, 247, 234)
$form = New-Object Windows.Forms.Form -Property @{ Text = '加圖到圖庫'; ClientSize = '820,600'; MinimumSize = '760,560'; StartPosition = 'CenterScreen'; BackColor = $green; AllowDrop = $true; Font = (New-Object Drawing.Font 'Microsoft JhengHei UI', 10) }
# 左邊：加新圖
$label = New-Object Windows.Forms.Label -Property @{ Text = '① 加新圖。故事集可留空，也可以打新的'; Location = '16,14'; AutoSize = $true }
$combo = New-Object Windows.Forms.ComboBox -Property @{ Location = '16,40'; Width = 330 }
Get-CollectionNames | ForEach-Object { [void]$combo.Items.Add($_) }
$drop = New-Object Windows.Forms.Button -Property @{ Text = "把圖片或資料夾拖到這裡`n或按一下選圖片"; Location = '16,82'; Size = '330,130'; FlatStyle = 'Flat'; BackColor = $paper; AllowDrop = $true }
$log = New-Object Windows.Forms.TextBox -Property @{ Location = '16,226'; Size = '330,314'; Anchor = 'Top,Bottom,Left'; Multiline = $true; ReadOnly = $true; ScrollBars = 'Vertical'; Text = '原圖不會被動到。這裡只會放進這台電腦的圖庫，推送到 GitHub 後才會公開。描述、繪師、人物都不會自動填，留空就不顯示。' }
$open = New-Object Windows.Forms.Button -Property @{ Text = '打開圖庫資料夾'; Location = '16,554'; Size = '150,32'; Anchor = 'Bottom,Left' }
# 右邊：寫描述
$label2 = New-Object Windows.Forms.Label -Property @{ Text = '② 點一張圖，寫繪師、人物和描述（舊圖也可以改）'; Location = '366,14'; AutoSize = $true }
$list = New-Object Windows.Forms.ListBox -Property @{ Location = '366,40'; Size = '438,150'; Anchor = 'Top,Left,Right'; DisplayMember = 'path'; HorizontalScrollbar = $true }
$preview = New-Object Windows.Forms.PictureBox -Property @{ Location = '366,200'; Size = '150,150'; SizeMode = 'Zoom'; BackColor = $paper; BorderStyle = 'FixedSingle' }
$labelArtist = New-Object Windows.Forms.Label -Property @{ Text = '繪師（可留空）'; Location = '530,200'; AutoSize = $true }
$artist = New-Object Windows.Forms.TextBox -Property @{ Location = '530,226'; Width = 274; Anchor = 'Top,Left,Right' }
$labelPeople = New-Object Windows.Forms.Label -Property @{ Text = '人物（只用來搜尋，不會顯示；用頓號隔開）'; Location = '530,258'; AutoSize = $true }
$people = New-Object Windows.Forms.TextBox -Property @{ Location = '530,284'; Width = 274; Anchor = 'Top,Left,Right' }
$state = New-Object Windows.Forms.Label -Property @{ Text = ''; Location = '530,316'; Size = '274,40'; Anchor = 'Top,Left,Right' }
$labelText = New-Object Windows.Forms.Label -Property @{ Text = '描述（可以換行，可留空）'; Location = '366,360'; AutoSize = $true }
$text = New-Object Windows.Forms.TextBox -Property @{ Location = '366,386'; Size = '438,154'; Anchor = 'Top,Bottom,Left,Right'; Multiline = $true; AcceptsReturn = $true; ScrollBars = 'Vertical' }
$save = New-Object Windows.Forms.Button -Property @{ Text = '存這張'; Location = '366,554'; Size = '110,32'; Anchor = 'Bottom,Left' }
$saveAll = New-Object Windows.Forms.Button -Property @{ Text = '套用到剛加的全部'; Location = '486,554'; Size = '170,32'; Anchor = 'Bottom,Left'; Enabled = $false }
$form.Controls.AddRange(@($label, $combo, $drop, $log, $open, $label2, $list, $preview, $labelArtist, $artist, $labelPeople, $people, $state, $labelText, $text, $save, $saveAll))

$script:justAdded = @()
function Show-Images([string]$select) {
    $list.BeginUpdate()
    $list.Items.Clear()
    foreach ($image in Get-Images) { [void]$list.Items.Add($image) }
    $list.EndUpdate()
    for ($i = 0; $i -lt $list.Items.Count; $i++) { if ($list.Items[$i].path -eq $select) { $list.SelectedIndex = $i } }
}
$list.Add_SelectedIndexChanged({
    $image = $list.SelectedItem
    if (-not $image) { return }
    $text.Text = ([string]$image.description).Replace("`r`n", "`n").Replace("`n", "`r`n")
    $artist.Text = [string]$image.artist
    $people.Text = [string]$image.people
    $state.Text = ''
    if ($preview.Image) { $preview.Image.Dispose(); $preview.Image = $null }
    $file = Join-Path $Root $image.path.Replace('/', '\')
    try {
        # 讀進記憶體再顯示，檔案才不會被這個視窗佔住
        $bytes = [IO.File]::ReadAllBytes($file)
        $preview.Image = [Drawing.Image]::FromStream((New-Object IO.MemoryStream (, $bytes)))
    } catch { $state.Text = '這張圖預覽不出來，但還是可以寫描述。' }
})
function Save-Current([string[]]$paths) {
    $changes = $paths | ForEach-Object { @{ path = $_; description = $text.Text; artist = $artist.Text; people = $people.Text } }
    Save-Images $changes
    $keep = if ($list.SelectedItem) { $list.SelectedItem.path } else { '' }
    Show-Images $keep
    $state.Text = '存好了（{0} 張）。推上線後才會公開。' -f @($paths).Count
}
$save.Add_Click({ if ($list.SelectedItem) { Save-Current @($list.SelectedItem.path) } })
$saveAll.Add_Click({ if ($script:justAdded.Count) { Save-Current $script:justAdded } })

function Start-Import([string[]]$paths) {
    $form.Cursor = 'WaitCursor'
    $before = @(Get-Images | ForEach-Object { $_.path })
    foreach ($path in $paths) {
        Import-Images @($path) $combo.Text | ForEach-Object { $log.AppendText("`r`n$_") }
        [Windows.Forms.Application]::DoEvents()
    }
    $script:justAdded = @(Get-Images | ForEach-Object { $_.path } | Where-Object { $before -notcontains $_ })
    $saveAll.Enabled = $script:justAdded.Count -gt 1
    $first = if ($script:justAdded.Count) { $script:justAdded[0] } else { '' }
    Show-Images $first
    $form.Cursor = 'Default'
}
foreach ($control in $form, $drop) {
    $control.Add_DragEnter({ if ($_.Data.GetDataPresent('FileDrop')) { $_.Effect = 'Copy' } })
    $control.Add_DragDrop({ Start-Import $_.Data.GetData('FileDrop') })
}
$drop.Add_Click({
    $dialog = New-Object Windows.Forms.OpenFileDialog -Property @{ Multiselect = $true; Filter = '圖片|*.jpg;*.jpeg;*.png;*.gif;*.bmp;*.webp;*.heic;*.tif;*.tiff' }
    if ($dialog.ShowDialog($form) -eq 'OK') { Start-Import $dialog.FileNames }
})
$open.Add_Click({ [void][IO.Directory]::CreateDirectory($Gallery); Start-Process explorer.exe "`"$Gallery`"" })
$form.Add_Shown({ Show-Images '' })
if ($env:ADD_IMAGES_TEST) { $form.Add_Shown({ $list.SelectedIndex = [Math]::Min(1, $list.Items.Count - 1); $form.Refresh(); $bitmap = New-Object Drawing.Bitmap $form.Width, $form.Height; $form.DrawToBitmap($bitmap, (New-Object Drawing.Rectangle 0, 0, $form.Width, $form.Height)); $bitmap.Save($env:ADD_IMAGES_TEST); $form.Close() }) }
[void]$form.ShowDialog()
