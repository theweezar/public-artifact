import { render } from 'preact';
import { App } from './app.jsx';
import './app.css';
import fontsUrl from '@app-fonts?url';

// A linked file, not part of the app's styles: the article frame links the same one.
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: fontsUrl }));

render(<App />, document.getElementById('app'));
