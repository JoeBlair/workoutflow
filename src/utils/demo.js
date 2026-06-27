import * as WebBrowser from 'expo-web-browser';

// Opens an in-app browser to a video demo for a movement. Searches YouTube by
// name + "form" — works for every movement with zero bundled assets. (When real
// owned demo clips exist, swap this to play those instead.)
export function openDemo(name) {
  const q = encodeURIComponent(`${name} exercise form how to`);
  return WebBrowser.openBrowserAsync(`https://www.youtube.com/results?search_query=${q}`).catch(
    () => {}
  );
}
