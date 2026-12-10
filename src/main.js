import './styles.css';
import { watchForUpdates } from './ui/update-banner.js';
import { start } from './ui/app.js';

watchForUpdates();
start();
