"""Optional publishing helper using the user's existing Git Credential Manager.
Tokens remain in process memory and are never printed or saved by this script.
python scripts/github_pages.py enable | status
"""
import json,os,subprocess,sys
import requests
REPO='xiejy155626/maping'
def session():
 env=dict(os.environ,GIT_TERMINAL_PROMPT='0',GCM_INTERACTIVE='never')
 result=subprocess.run(['git','-c','credential.interactive=never','credential','fill'],input='protocol=https\nhost=github.com\nusername=xiejy155626\n\n',text=True,capture_output=True,env=env,timeout=30)
 if result.returncode:raise SystemExit('No usable local Git login. Complete Git Credential Manager authentication first.')
 values=dict(line.split('=',1) for line in result.stdout.splitlines() if '=' in line)
 token=values.get('password')
 if not token:raise SystemExit('Git credential helper returned no credential.')
 s=requests.Session();s.trust_env=False
 s.headers.update(Authorization='Bearer '+token,Accept='application/vnd.github+json',**{'X-GitHub-Api-Version':'2026-03-10'})
 user=s.get('https://api.github.com/user',timeout=30);user.raise_for_status()
 if user.json().get('login','').lower()!='xiejy155626':raise SystemExit('Authenticated identity does not match the intended repository owner; stopped.')
 return s
def main():
 s=session();base='https://api.github.com/repos/'+REPO
 action=sys.argv[1] if len(sys.argv)>1 else 'status'
 if action=='enable':
  r=s.get(base+'/pages',timeout=30)
  if r.status_code==404:r=s.post(base+'/pages',json={'build_type':'workflow'},timeout=30)
  elif r.status_code==200 and r.json().get('build_type')!='workflow':r=s.put(base+'/pages',json={'build_type':'workflow'},timeout=30)
  if r.status_code not in [200,201,204]:raise SystemExit(f'Pages setup failed: HTTP {r.status_code} '+str(r.json().get('message','')))
  print('Pages configured for GitHub Actions:',REPO)
 elif action=='status':
  r=s.get(base+'/actions/runs',params={'per_page':5},timeout=30);r.raise_for_status()
  print(json.dumps([dict(id=x['id'],name=x['name'],status=x['status'],conclusion=x['conclusion'],head_sha=x['head_sha'],url=x['html_url']) for x in r.json()['workflow_runs']],indent=2))
  p=s.get(base+'/pages',timeout=30);print('Pages:',p.status_code,{k:p.json().get(k) for k in ['html_url','status','build_type']})
 else:raise SystemExit('Use enable or status.')
if __name__=='__main__':main()
