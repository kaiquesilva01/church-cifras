import { initDemo, type Demo } from './demo';
import { initStory } from './story';

const demo: Demo = initDemo((index) => story.goTo(index));
const story = initStory(() => demo);
