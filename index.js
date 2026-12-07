/**
 * React Native entry point.
 *
 * `name` must match the component name returned by MainActivity.getMainComponentName()
 * on the Android side, otherwise the app renders a blank screen.
 */
import {AppRegistry} from 'react-native';
import App from './App';
import {name as appName} from './app.json';

AppRegistry.registerComponent(appName, () => App);
