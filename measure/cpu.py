# 1秒ごとに全体のCPUと、種類ごとのプロセスのCPU時間を足して書く
import os,time,json,re
hz=os.sysconf('SC_CLK_TCK')
def group(cmd,comm):
    if 'headless_shell' in cmd or 'chrome' in comm:
        m=re.search(r'--type=([a-z-]+)',cmd); return 'chrome:'+(m.group(1) if m else 'browser')
    if comm.startswith('next-server') or 'next/dist' in cmd: return 'next'
    if 'playwright' in cmd: return 'pw-worker' if 'process.js' in cmd else 'pw-main'
    if comm.startswith('postgres'): return 'postgres'
    if comm in('kong','nginx'): return 'kong'
    if comm.startswith('postgrest'): return 'postgrest'
    if comm in('auth','gotrue'): return 'gotrue'
    if comm=='node': return 'node-other'
    if comm.startswith(('docker','containerd','runc')): return 'docker'
    return 'other'
prev={};out=open('test-results/measure/cpu.jsonl','a',buffering=1)
ps=None
while True:
    s=list(map(int,open('/proc/stat').readline().split()[1:9]))
    acc={}
    seen={}
    for p in os.listdir('/proc'):
        if not p.isdigit(): continue
        try:
            st=open(f'/proc/{p}/stat').read(); comm=st[st.index('(')+1:st.rindex(')')]; f=st[st.rindex(')')+2:].split()
            t=int(f[11])+int(f[12]); key=(p,f[19]); old=prev.get(key)
            if old is None: g=group(open(f'/proc/{p}/cmdline').read().replace('\0',' '),comm); d=t if ps else 0
            else: g,o=old; d=t-o
            seen[key]=(g,t); acc[g]=acc.get(g,0)+d
        except (FileNotFoundError,ProcessLookupError): pass
    if ps:
        d=[a-b for a,b in zip(s,ps)]; tot=sum(d) or 1
        out.write(json.dumps({'at':int(time.time()*1000),'busy':round(1-(d[3]+d[4])/tot,3),'iow':round(d[4]/tot,3),'steal':round(d[7]/tot,3),'g':{k:round(v/hz,2) for k,v in acc.items() if v}})+'\n')
    ps=s;prev=seen;time.sleep(1)
