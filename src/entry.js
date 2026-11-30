import OBR from '@owlbear-rodeo/sdk';
import { startRainLastStand } from './main.js';

const cleanup = startRainLastStand(OBR);
if (import.meta.hot) import.meta.hot.dispose(cleanup);
