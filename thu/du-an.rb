# ruby du-an.rb <file.swift> <thư mục ra> <tên lớp thử>
require 'xcodeproj'
require 'fileutils'
src, out, name = ARGV[0], File.expand_path(ARGV[1]), ARGV[2]
FileUtils.mkdir_p(out); FileUtils.cp(src, out)
project = Xcodeproj::Project.new(File.join(out, "#{name}.xcodeproj"))
target = project.new_target(:ui_test_bundle, name, :ios, '17.0', nil, :swift)
target.add_file_references([project.new_file(File.basename(src))])
target.build_configurations.each do |config|
  config.build_settings.merge!('PRODUCT_NAME' => name, 'PRODUCT_BUNDLE_IDENTIFIER' => 'com.baonguyen.khoanhkhac.thu', 'GENERATE_INFOPLIST_FILE' => 'YES', 'SWIFT_VERSION' => '5.0',
                               'CODE_SIGN_IDENTITY' => '-', 'CODE_SIGN_STYLE' => 'Manual', 'TEST_TARGET_NAME' => '', 'USES_XCTRUNNER' => 'YES')
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(target); scheme.add_test_target(target); scheme.save_as(project.path, name, true)
puts project.path
