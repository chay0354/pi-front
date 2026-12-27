// Must stay first: crash reporting, then the guard that keeps a fatal JS
// error from aborting the release app.
import './utils/sentry';
import './utils/fatalErrorGuard';
import './i18nManagerWebPatch';
import './rtlInit';
import {disableAndroidImageFade} from './utils/preloadAppAssets';

disableAndroidImageFade();

import {registerRootComponent} from 'expo';
import AppRoot from './components/AppRoot';

export {textAlign, flexEnd, flexStart} from './utils/rtlLayout';

registerRootComponent(AppRoot);
