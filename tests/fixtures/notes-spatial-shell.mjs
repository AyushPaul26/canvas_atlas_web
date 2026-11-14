import {app,BrowserWindow} from 'electron';
import {join} from 'node:path';
const root=process.env.ATLAS_FIXTURE_ROOT;
if(!root)throw new Error('An isolated fixture profile is required.');
app.setPath('userData',root);
app.whenReady().then(async()=>{
  const window=new BrowserWindow({show:false,width:1280,height:720,useContentSize:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  await window.loadFile(join(process.cwd(),'apps/desktop/out/renderer/notes-spatial.html'));
});
app.on('window-all-closed',()=>app.quit());
