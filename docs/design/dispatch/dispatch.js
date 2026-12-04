import { startDispatch } from '../../../src/dispatch/dispatch.js';
import { tendedPosting } from './posting.js';

startDispatch(tendedPosting(), { specimen: true });
