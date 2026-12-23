# Tạo dự án Xcode tạm để thử thêm tiện ích ra màn hình chính máy ảo:  ruby tests/tienich-ui.rb /tmp/ui
require 'xcodeproj'
require 'fileutils'
out = File.expand_path(ARGV[0])
FileUtils.mkdir_p(out)
FileUtils.cp(File.join(__dir__, 'tienich-ui.swift'), out)
project = Xcodeproj::Project.new(File.join(out, 'ThuTienIch.xcodeproj'))
target = project.new_target(:ui_test_bundle, 'ThuTienIch', :ios, '17.0', nil, :swift)
target.add_file_references([project.new_file('tienich-ui.swift')])
target.build_configurations.each do |config|
  config.build_settings.merge!('PRODUCT_NAME' => 'ThuTienIch', 'PRODUCT_BUNDLE_IDENTIFIER' => 'com.baonguyen.khoanhkhac.thu', 'GENERATE_INFOPLIST_FILE' => 'YES', 'SWIFT_VERSION' => '5.0',
                               'CODE_SIGN_IDENTITY' => '-', 'CODE_SIGN_STYLE' => 'Manual', 'TEST_TARGET_NAME' => '', 'USES_XCTRUNNER' => 'YES')
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(target)
scheme.add_test_target(target)
scheme.save_as(project.path, 'ThuTienIch', true)
puts project.path
