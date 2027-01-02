import {WorkflowEntrypoint} from 'cloudflare:workers';
import api,{reviewMailboxSnapshot,reviewTargets,studySources,studyDraft} from './index.mjs';

// One provider per step. Only opaque sender IDs and check results enter Workflow state.
// The timer is not capable of approving or dispatching campaigns.
export class MailboxReview extends WorkflowEntrypoint {
  async run(event,step){
    if(event.payload?.op==='proposal')return step.do('Editorial review',{retries:{limit:0,delay:'1 minute'}},()=>studyDraft(this.env,event.payload));
    if(event.payload?.op==='market')return step.do('Public market study',()=>studySources(this.env,event.payload.term,event.payload.city));
    const key=event.payload?.key;
    if(!key)return {active:false};
    let count=0;
    for(let cycle=0;cycle<20;cycle++){
      const ids=await step.do('Accounts '+cycle,async()=>reviewTargets(this.env,key));
      if(!ids)return {active:false};
      for(const [i,id] of ids.entries()){
        await step.do('Mailbox '+cycle+'-'+i,{retries:{limit:1,delay:'2 minutes',backoff:'constant'}},async()=>{
          await reviewMailboxSnapshot(this.env,id);
          return true;
        });
      }
      count+=ids.length+2;
      await step.sleep('Pause '+cycle,'4 hours');
      if(count>900)break;
    }
    // Continue with a fresh instance before the durable step history fills up.
    await step.do('Continue monitoring',async()=>{
      if(!await reviewTargets(this.env,key))return false;
      const id='review-'+event.instanceId.slice(-36)+'-'+event.timestamp.getTime();
      await this.env.MONITOR.create({id,params:{key}});
      return true;
    });
  }
}
export default api;
