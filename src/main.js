import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { start } from './ui/app.js';

registerSW({ immediate: true });
start();
