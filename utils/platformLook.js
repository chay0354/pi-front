import {Platform} from 'react-native';

/**
 * True where the screen should look like the iPhone app: iPhone itself and the
 * phone website. Android keeps its own sizes. Use it for styles and layout only;
 * for a native capability keep checking `Platform.OS === 'ios'`.
 */
export const IOS_LOOK = Platform.OS !== 'android';
