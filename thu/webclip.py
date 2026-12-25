# webclip.py <udid> <url> <tên> <icon.png>: đặt sẵn một web ngoài màn hình chính, như sau khi bấm "Thêm vào MH chính"
import os, plistlib, shutil, sys, uuid
udid, url, title, icon = sys.argv[1:5]
at = os.path.expanduser(f'~/Library/Developer/CoreSimulator/Devices/{udid}/data/Library/WebClips/{uuid.uuid4().hex.upper()}.webclip')
os.makedirs(at)
plistlib.dump({'ClassicMode': False, 'ConfigurationIsManaged': False, 'ContentMode': 'UIWebClipContentModeRecommended', 'FullScreen': True, 'IconIsPrecomposed': True, 'IconIsScreenShotBased': False,
  'IgnoreManifestScope': False, 'IsAppClip': False, 'Orientations': 0, 'RemovalDisallowed': False, 'ScenelessBackgroundLaunch': False, 'StatusBarStyle': 'UIWebClipStatusBarStyleBlackTranslucent', 'Title': title, 'URL': url},
  open(at + '/Info.plist', 'wb'), fmt=plistlib.FMT_BINARY)
shutil.copy(icon, at + '/icon.png'); print(at)
