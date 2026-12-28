import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

// The web server streams these generated resources from the same Pages origin.
// The account config has its own project-pinned validator. The Pages workflow
// removes the five retired files after preparing the interface.
const streamed=/^assets\/(?:(?:extra-practice|practice-previews)\/[A-Za-z0-9_-]+\.webp|(?:igcse|extra-papers)\/[A-Za-z0-9_-]+\.pdf)$/;
const skip=new Set(['wk-release.json','account-config.json','app.js','mock-data.js',
  'data/mock-P1.json','data/mock-P2.json','data/mock-P3.json']);

export function writeInventory(root,env){
  const files=Object.create(null);
  function visit(dir){
    for(const item of readdirSync(join(root,dir),{withFileTypes:true})){
      if(item.name.startsWith('.'))continue;
      const path=dir+item.name;
      if(item.isDirectory()){visit(path+'/');continue;}
      if(!item.isFile())throw Error('Unexpected release entry '+path);
      if(skip.has(path)||streamed.test(path))continue;
      const bytes=readFileSync(join(root,path));
      files[path]=[bytes.length,createHash('sha256').update(bytes).digest('hex')];
    }
  }
  visit('');
  const manifest={schema:1,repository:env.GITHUB_REPOSITORY,commit:env.GITHUB_SHA,
    runId:Number(env.GITHUB_RUN_ID),attempt:Number(env.GITHUB_RUN_ATTEMPT),
    number:Number(env.GITHUB_RUN_NUMBER),files};
  writeFileSync(join(root,'wk-release.json'),JSON.stringify(manifest)+'\n');
  console.log('Indexed',Object.keys(files).length,'static files for the mirror.');
}
