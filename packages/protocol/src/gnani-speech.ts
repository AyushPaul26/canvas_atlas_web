import {z} from 'zod';

export const GNANI_LANGUAGES=[
  {id:'auto',name:'Auto-detect'}, {id:'en-IN',name:'English'}, {id:'hi-IN',name:'Hindi'},
  {id:'hi-en',name:'Hinglish'}, {id:'ta-IN',name:'Tamil'}, {id:'te-IN',name:'Telugu'},
  {id:'kn-IN',name:'Kannada'}, {id:'ml-IN',name:'Malayalam'}, {id:'mr-IN',name:'Marathi'},
  {id:'pa-IN',name:'Punjabi'}, {id:'bn-IN',name:'Bengali'}, {id:'gu-IN',name:'Gujarati'},
] as const;
export const gnaniVoiceSettingsSchema=z.object({
  modelId:z.enum(['timbre-v3.0','timbre-v2.5']).default('timbre-v3.0'),
  voiceId:z.string().min(1).max(80).regex(/^[A-Za-z]+$/).default('Shivani'),
  language:z.enum(GNANI_LANGUAGES.map(value=>value.id)).default('auto'),
}).strict();
export type GnaniVoiceSettings=z.infer<typeof gnaniVoiceSettingsSchema>;
export const GNANI_DEFAULTS:GnaniVoiceSettings=gnaniVoiceSettingsSchema.parse({});

// Versioned supported voices, not an invented account-catalog endpoint.
// Source: https://docs.gnani.ai/api/TTS/available-voices (verified 2026-11-10).
const v3=[
  'Anitasingh','Chetana','Kalpana','Lakshmi','Lakshmidevi','Neelam','Priyasharm','Rajni','Rekha','Riyaa','Shivani','Shruthi','Sneha','Sohini','Sunaina','Swathi','Tarika','Vasudha',
  'Arko','Avinash','Devansh','Harshad','Mahendra','Manjunath','Nitin','Prakash','Rahulmehta','Rajeev','Rakesh','Santosh','Shubham','Vikramdasu','Vinod','Yashraj',
];
const recommendedV3:Record<string,string[]>={
  'hi-IN':['Arko','Avinash','Chetana','Devansh','Harshad','Kalpana','Lakshmi','Prakash','Priyasharm','Riyaa','Santosh','Shivani','Shubham','Sohini','Sunaina','Swathi','Tarika','Yashraj'],
  'en-IN':['Arko','Mahendra','Priyasharm','Sohini','Sunaina'],
  'ta-IN':['Arko','Avinash','Kalpana','Prakash','Riyaa','Shubham','Sunaina','Tarika'],
  'te-IN':['Arko','Chetana','Devansh','Harshad','Kalpana','Lakshmi','Rajeev','Rakesh','Riyaa','Shubham','Sunaina','Swathi','Tarika','Vasudha','Vinod','Yashraj'],
  'kn-IN':['Prakash','Shruthi','Shubham','Sneha','Sunaina'],
  'ml-IN':['Rajni','Shubham','Sunaina','Tarika'],
  'mr-IN':['Anitasingh','Arko','Avinash','Chetana','Lakshmi','Lakshmidevi','Manjunath','Neelam','Prakash','Priyasharm','Shivani','Sunaina','Tarika','Yashraj'],
  'pa-IN':['Chetana','Devansh','Harshad','Kalpana','Lakshmi','Neelam','Prakash','Priyasharm','Rakesh','Riyaa','Shubham','Sneha','Sunaina','Tarika','Vinod'],
  'bn-IN':['Arko','Avinash','Chetana','Kalpana','Lakshmi','Prakash','Priyasharm','Rakesh','Santosh','Shivani','Shubham','Sohini','Swathi','Vasudha','Yashraj'],
  'gu-IN':['Arko','Harshad','Kalpana','Lakshmi','Mahendra','Rajeev','Rekha','Riyaa','Santosh','Shivani','Shruthi','Sunaina','Swathi','Tarika','Vikramdasu'],
};
const v25:Record<string,string[]>={
  'en-IN':['Kaveri','Trupti','Devika','Pranav','Shlok','Girish'],
  'hi-IN':['Nalini','Bhavna','Yashvi','Urmila','Jwala','Chitra','Ambuja','Deepak','Roopesh','Vikrant','Hemraj','Jalaj','Omkar'],
  'hi-en':['Poorvi'],'ta-IN':['Asmita','Trisha','Brinda','Vedika','Noopur'],
  'te-IN':['Suhana','Lehara','Lavanya','Yukti','Varuni'],'kn-IN':['Saanvi','Kavin'],
  'ml-IN':['Reshma','Riyaan'],'mr-IN':['Zahira','Ishaan'],'bn-IN':['Kirra','Dhruva'],
  'gu-IN':['Falak','Veera'],'pa-IN':['Mehuli','Zayan'],
};
export function preferredGnaniVoices(settings:Pick<GnaniVoiceSettings,'modelId'|'language'>):string[]{
  return (settings.modelId==='timbre-v3.0'?recommendedV3:v25)[settings.language]??[];
}
export function gnaniVoices(settings:Pick<GnaniVoiceSettings,'modelId'|'language'>):string[]{
  // Hinglish has a dedicated v2.5 voice; v3 mixed-language speech uses auto.
  if(settings.modelId==='timbre-v3.0')return settings.language==='hi-en'?[]:[...v3];
  return settings.language==='auto'?Object.values(v25).flat():[...(v25[settings.language]??[])];
}
export function validateGnaniVoice(value:unknown):GnaniVoiceSettings{
  const settings=gnaniVoiceSettingsSchema.parse(value);
  if(!gnaniVoices(settings).includes(settings.voiceId))throw new Error('Choose a Gnani voice supported by this model and language.');
  return settings;
}
