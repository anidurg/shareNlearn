require 'xcodeproj'
require 'fileutils'
root = File.expand_path(__dir__)
app_dir = File.join(root, 'ios/App')
project = Xcodeproj::Project.open(File.join(app_dir, 'App.xcodeproj'))
app = project.targets.find { |t| t.name == 'App' } or abort 'Missing App target'
abort 'Extension already exists' if project.targets.any? { |t| t.name == 'ShareExtension' }
FileUtils.cp_r(File.join(root, 'share-extension'), app_dir)
group = project.main_group.new_group('ShareExtension', 'share-extension')
source = group.new_file('ShareViewController.swift')
inbox_source = group.new_file('InboxViewController.swift')
keychain_source = group.new_file('SessionKeychain.swift')
session_source = group.new_file('SessionPlugin.swift')
app.add_file_references([inbox_source, keychain_source, session_source])
storyboard = File.join(app_dir, 'App/Base.lproj/Main.storyboard')
xml = File.read(storyboard)
abort 'Missing Capacitor bridge controller' unless xml.include?('customClass="CAPBridgeViewController"')
xml = xml.sub('customClass="CAPBridgeViewController" customModule="Capacitor"', 'customClass="SessionBridgeViewController" customModule="App"')
abort 'Unable to register session bridge' unless xml.include?('customClass="SessionBridgeViewController"')
File.write(storyboard, xml)
group.new_file('Info.plist')
group.new_file('AppGroup.entitlements')
target = project.new_target(:app_extension, 'ShareExtension', :ios, '14.0')
target.add_file_references([source])
target.build_configurations.each do |c|
  host = app.build_configurations.find { |h| h.name == c.name }
  c.build_settings.merge!({
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.sharenlearn.app.ShareExtension',
    'PRODUCT_NAME' => '$(TARGET_NAME)',
    'INFOPLIST_FILE' => 'share-extension/Info.plist',
    'GENERATE_INFOPLIST_FILE' => 'NO',
    'CODE_SIGN_ENTITLEMENTS' => 'share-extension/AppGroup.entitlements',
    'SWIFT_VERSION' => '5.0',
    'APPLICATION_EXTENSION_API_ONLY' => 'YES',
    'SKIP_INSTALL' => 'YES',
    'TARGETED_DEVICE_FAMILY' => '1,2',
    'IPHONEOS_DEPLOYMENT_TARGET' => host.build_settings.fetch('IPHONEOS_DEPLOYMENT_TARGET', '14.0'),
    'MARKETING_VERSION' => host.build_settings.fetch('MARKETING_VERSION', '1.0'),
    'CURRENT_PROJECT_VERSION' => host.build_settings.fetch('CURRENT_PROJECT_VERSION', '1')
  })
  host.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'share-extension/AppGroup.entitlements'
end
app.add_dependency(target)
embed = app.new_copy_files_build_phase('Embed App Extensions')
embed.dst_subfolder_spec = '13'
build_file = embed.add_file_reference(target.product_reference)
build_file.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
project.save
