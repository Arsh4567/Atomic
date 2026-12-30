import outstandBack from '../assets/mascot/outstand-back.webp';
import outstandCelebrating from '../assets/mascot/outstand-celebrating.webp';
import outstandExplaining from '../assets/mascot/outstand-explaining.webp';
import outstandGrumpy from '../assets/mascot/outstand-grumpy.webp';
import outstandListening from '../assets/mascot/outstand-listening.webp';
import outstandSad from '../assets/mascot/outstand-sad.webp';
import outstandSide from '../assets/mascot/outstand-side.webp';
import outstandSurprised from '../assets/mascot/outstand-surprised.webp';
import outstandThinking from '../assets/mascot/outstand-thinking.webp';
import outstandThreeQuarter from '../assets/mascot/outstand-three-quarter.webp';
import outstandWelcome from '../assets/mascot/outstand-welcome.webp';
import type { OutstandPose } from './outstandTour';

export const OUTSTAND_SPRITES: Record<OutstandPose, string> = {
  welcome: outstandWelcome,
  'three-quarter': outstandThreeQuarter,
  side: outstandSide,
  back: outstandBack,
  explaining: outstandExplaining,
  thinking: outstandThinking,
  celebrating: outstandCelebrating,
  listening: outstandListening,
  surprised: outstandSurprised,
  grumpy: outstandGrumpy,
  sad: outstandSad,
};
