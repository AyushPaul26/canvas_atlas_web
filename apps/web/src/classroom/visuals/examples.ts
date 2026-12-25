// Ready-made social studies scenes for the Visual lab, so a map, a timeline and a chart can be explored without a lesson.
import type { BoardSceneInput } from '../../../../../packages/protocol/src/board-scene';

export type Example = { id: string; title: string; about: string; learn: string; scene: BoardSceneInput };
export const examples: Example[] = [
  {
    id: 'independence',
    title: 'India’s road to independence',
    about: 'Ninety years on a map and a timeline. Open an event to go to where it happened.',
    learn: 'The Indian independence movement',
    scene: {
      map: {
        region: 'india',
        places: [
          { id: 'meerut', label: 'Meerut', at: [77.71, 28.98], kind: 'battle', note: 'Soldiers of the East India Company rose here on 10 May 1857.' },
          { id: 'bombay', label: 'Bombay (Mumbai)', at: [72.83, 18.97], kind: 'city', note: 'The Congress first met here in 1885, and the Quit India call was made here in 1942.' },
          { id: 'calcutta', label: 'Calcutta (Kolkata)', at: [88.36, 22.57], kind: 'city', note: 'Capital of British India until 1911 and a centre of the Swadeshi movement.' },
          { id: 'champaran', label: 'Champaran', at: [84.5, 26.65], kind: 'event', note: 'Farmers here were forced to grow indigo.' },
          { id: 'amritsar', label: 'Amritsar', at: [74.87, 31.63], kind: 'event', note: 'Troops fired on an unarmed crowd in Jallianwala Bagh in 1919.' },
          { id: 'dandi', label: 'Dandi', at: [72.79, 20.89], kind: 'event', note: 'Gandhi picked up salt on this beach on 6 April 1930, breaking the salt law.' },
          { id: 'delhi', label: 'Delhi', at: [77.21, 28.61], kind: 'capital', note: 'The flag of free India was raised here in August 1947.' },
        ],
        routes: [
          {
            id: 'salt-march',
            label: 'Salt March',
            points: [
              [72.58, 23.06],
              [72.86, 22.69],
              [73.0, 21.7],
              [72.83, 21.17],
              [72.95, 20.95],
              [72.79, 20.89],
            ],
            tone: 'gold',
          },
        ],
        areas: [],
      },
      timeline: {
        events: [
          { id: 'e1857', label: 'The uprising of 1857', when: '1857', year: 1857, place: 'meerut', tone: 'rose', note: 'It spread from Meerut across north India. After it, the British Crown took over from the Company.' },
          { id: 'e1885', label: 'Indian National Congress founded', when: '1885', year: 1885, place: 'bombay', tone: 'sky', note: '72 delegates met in Bombay in December 1885.' },
          { id: 'e1905', label: 'Partition of Bengal and Swadeshi', when: '1905', year: 1905, place: 'calcutta', tone: 'rose', note: 'People boycotted British goods and bought Indian-made ones. The partition was undone in 1911.' },
          { id: 'e1917', label: 'Champaran satyagraha', when: '1917', year: 1917, place: 'champaran', tone: 'mint', note: 'Gandhi’s first satyagraha in India won relief for indigo farmers.' },
          { id: 'e1919', label: 'Jallianwala Bagh massacre', when: '13 April 1919', year: 1919.3, place: 'amritsar', tone: 'rose', note: 'Hundreds of people at a peaceful meeting were killed. It turned many Indians against British rule.' },
          { id: 'e1930', label: 'Salt March to Dandi', when: 'March–April 1930', year: 1930.2, place: 'dandi', tone: 'gold', note: 'Gandhi and his followers walked about 385 km in 24 days to make salt.' },
          { id: 'e1942', label: 'Quit India movement', when: 'August 1942', year: 1942.6, place: 'bombay', tone: 'violet', note: '“Do or die”: the call for British rule to end at once. Leaders were arrested the next morning.' },
          { id: 'e1947', label: 'Independence and Partition', when: '15 August 1947', year: 1947.6, place: 'delhi', tone: 'mint', note: 'India became free. Partition created Pakistan and forced millions of people to move.' },
        ],
      },
    },
  },
  {
    id: 'silk-road',
    title: 'The Silk Road',
    about: 'The overland trade routes between China and the Mediterranean, over real mountains and deserts.',
    learn: 'The Silk Road',
    scene: {
      map: {
        region: 'asia',
        places: [
          { id: 'xian', label: 'Chang’an (Xi’an)', at: [108.94, 34.34], kind: 'capital', note: 'The capital of Han and Tang China, and the eastern end of the road.' },
          { id: 'dunhuang', label: 'Dunhuang', at: [94.66, 40.14], kind: 'monument', note: 'An oasis where the route split around the desert. Its caves hold Buddhist paintings.' },
          { id: 'kashgar', label: 'Kashgar', at: [75.99, 39.47], kind: 'city', note: 'Where the northern and southern desert routes met again.' },
          { id: 'samarkand', label: 'Samarkand', at: [66.97, 39.65], kind: 'city', note: 'Home of the Sogdian merchants who carried much of the trade.' },
          { id: 'baghdad', label: 'Baghdad', at: [44.37, 33.31], kind: 'capital', note: 'Capital of the Abbasid caliphs from 762, and a centre of learning.' },
          { id: 'antioch', label: 'Antioch', at: [36.16, 36.2], kind: 'port', note: 'Goods went on from here to the Mediterranean Sea.' },
        ],
        routes: [
          { id: 'main-road', label: 'Silk Road', points: [[108.94, 34.34], [103.8, 36.06], [94.66, 40.14], [86.2, 41.7], [75.99, 39.47], [66.97, 39.65], [62.19, 37.66], [51.4, 35.6], [44.37, 33.31], [38.27, 34.55], [36.16, 36.2]], tone: 'gold' },
        ],
        areas: [],
      },
    },
  },
  {
    id: 'population',
    title: 'India’s growing population',
    about: 'Seven censuses since independence. Point at a mark to read it.',
    learn: 'Population growth in India',
    scene: {
      chart: {
        kind: 'bar',
        title: 'Population of India at each census',
        unit: 'million people',
        labels: ['1951', '1961', '1971', '1981', '1991', '2001', '2011'],
        series: [{ id: 'population', label: 'Population', values: [361, 439, 548, 683, 846, 1029, 1211] }],
        source: 'Census of India, rounded',
      },
    },
  },
];
