import {createCanary} from './detectors.js';
if(process.argv.length!==2){console.error('Usage: pnpm phase2:canary');process.exitCode=2;}else{console.log(createCanary());}
