import type {DatabaseSync} from 'node:sqlite';
import {visualStoryPlanSchema,type VisualStoryPlan} from '../../../../../packages/protocol/src/visual-story';
import {databaseTransaction} from './database';

/** Story revisions are immutable, just like accepted teaching beats. */
export class StoryRepository {
  constructor(private readonly db:DatabaseSync){}
  save(sessionId:string,input:VisualStoryPlan):void{
    const plan=visualStoryPlanSchema.parse(input);
    databaseTransaction(this.db,()=>{
      const existing=this.load(sessionId,plan.id,plan.revision);
      if(existing){if(JSON.stringify(existing)!==JSON.stringify(plan))throw new Error('A saved story revision is immutable.');return;}
      this.db.prepare('INSERT INTO visual_story_plans(session_id,story_id,revision,payload) VALUES(?,?,?,?)').run(sessionId,plan.id,plan.revision,JSON.stringify(plan));
    });
  }
  load(sessionId:string,storyId:string,revision:number):VisualStoryPlan|undefined{
    const row=this.db.prepare('SELECT payload FROM visual_story_plans WHERE session_id=? AND story_id=? AND revision=?').get(sessionId,storyId,revision) as {payload:string}|undefined;
    return row?visualStoryPlanSchema.parse(JSON.parse(row.payload)):undefined;
  }
  latest(sessionId:string,conceptId:string):VisualStoryPlan|undefined{
    const row=this.db.prepare("SELECT payload FROM visual_story_plans WHERE session_id=? AND json_extract(payload,'$.conceptId')=? ORDER BY rowid DESC LIMIT 1").get(sessionId,conceptId) as {payload:string}|undefined;
    return row?visualStoryPlanSchema.parse(JSON.parse(row.payload)):undefined;
  }
}
