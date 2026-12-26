"""加圖到圖庫的小幫手：讀、寫 metadata.json 裡每張圖的描述和繪師。
    py -3 -X utf8 image_notes.py list 輸出檔     把圖庫所有的圖列成 JSON
    py -3 -X utf8 image_notes.py set 輸入檔      照輸入檔 [{path, description, artist}] 改寫
"""
import json, sys
from pathlib import Path

FILE = Path(__file__).resolve().parent.parent / 'metadata.json'


def is_placeholder(entry):
    return entry.get('description') == f"關於 {entry['path'].split('/')[-1]} 的簡要說明。"


def main(action, other):
    entries = json.loads(FILE.read_text(encoding='utf-8'))
    if action == 'list':
        images = [{'path': e['path'], 'description': '' if is_placeholder(e) else e.get('description', ''), 'artist': e.get('artist', '')}
                  for e in entries if e.get('type') == 'image']
        Path(other).write_text(json.dumps(images, ensure_ascii=False), encoding='utf-8')
    elif action == 'set':
        wanted = {item['path']: item for item in json.loads(Path(other).read_text(encoding='utf-8-sig'))}
        for entry in entries:
            item = wanted.get(entry['path'])
            if not item:
                continue
            entry['description'] = item.get('description', '').replace('\r\n', '\n').strip()
            artist = item.get('artist', '').strip()
            if artist:
                entry['artist'] = artist
            else:
                entry.pop('artist', None)
        FILE.write_text(json.dumps(entries, ensure_ascii=False, indent=4), encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
