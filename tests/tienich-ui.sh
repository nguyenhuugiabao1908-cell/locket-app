#!/bin/bash
# Cài app vào máy ảo đang chạy, thêm tiện ích ra màn hình chính như người dùng làm rồi chụp lại. Chỉ chạy trên GitHub Actions.
# Dùng: UDID=... tests/tienich-ui.sh <App.app> <thư mục để ảnh> <nhánh có ảnh mẫu>
set -eu
APP=$1 OUT=$2 REF=$3
mkdir -p "$OUT"
if [ ! -d /tmp/ui/ThuTienIch.xcodeproj ]; then
  gem list -i xcodeproj > /dev/null || sudo gem install xcodeproj --no-document
  ruby tests/tienich-ui.rb /tmp/ui
fi
# Gỡ bản cũ trước: nó đang giữ trạng thái khóa hoặc gói mẫu của lần thử trên.
xcrun simctl uninstall "$UDID" com.baonguyen.khoanhkhac
xcrun simctl install "$UDID" "$APP"
GOI=$(python3 - "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/$REF/www/mini/mau.jpg" <<'PY'
import base64, datetime, json, sys, time
raw, frames = sys.argv[1], json.load(open('www/mini/khung.json'))
at = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
print(base64.b64encode(json.dumps({'v': 1, 'at': int(time.time() * 1000), 'uid': 'toi', 'seen': '2026-01-01T00:00:00.000Z', 'frame': next(f for f in frames if f['id'] == 'meo'),
  'streak': {'count': 12, 'day': time.strftime('%Y%m%d')}, 'people': {'an': ['Nguyệt Anh', raw]},
  'posts': [{'id': 'a', 'user': 'an', 'at': at, 'photo': raw, 'caption': {'text': 'Nữa rùi đóo', 'icon': '🚂', 'colors': [], 'color': '#FFFFFF'}}]}).encode()).decode())
PY
)
TEST_RUNNER_GOI="$GOI" TEST_RUNNER_THUMUC="$OUT" xcodebuild test -project /tmp/ui/ThuTienIch.xcodeproj -scheme ThuTienIch -destination "id=$UDID" -derivedDataPath /tmp/ui/build > "$OUT/ui.log" 2>&1 || true
grep -E "THU |error:|TEST " "$OUT/ui.log" | tail -40
