// Adds to app.json what depends on an ID that may not be filled in yet.
module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (iosClientId) {
    // How Google returns people to CarBank on an iPhone: the ID written backwards
    const iosUrlScheme = iosClientId.split('.').reverse().join('.');
    config.plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  }
  return config;
};
