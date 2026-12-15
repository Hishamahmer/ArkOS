"""Re-mux the last stereo mix. Keep first exports and compare every video packet."""
from pathlib import Path
import hashlib,shutil,json,subprocess
first=Path('qa/prewidth')
first.mkdir(exist_ok=True)
def video_hash(p):
    return subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(p),'-map','0:v:0','-c','copy','-f','hash','-hash','sha256','-']).decode().strip()
def commit():
    manifest=Path('qa/analysis.json')
    if not (first/'analysis.json').exists():
        for name in ('analysis.json','earshot.png','AMD-World-Labs_1080p-words.json'):
            shutil.copy2(Path('qa')/name,first/name)
    info=json.loads((first/'analysis.json').read_text(encoding='utf8'))
    assert len(info)==4
    report=[]
    for rec in info:
        dst=Path('FINAL')/rec['file']
        src=first/rec['file']
        if not src.exists():
            assert hashlib.sha256(dst.read_bytes()).hexdigest()==rec['sha256']
            shutil.copy2(dst,src)
        assert hashlib.sha256(src.read_bytes()).hexdigest()==rec['sha256']
        print('Stereo mix for',dst.name,flush=True)
        temp=first/('stereo-'+dst.name)
        subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(src),'-i','audio/mix.wav','-map','0:v:0','-map','1:a:0','-map_metadata','0','-c:v','copy','-c:a','aac','-ar','48000','-b:a','256k' if rec['width']==1080 else '160k','-movflags','+faststart',str(temp)],check=True)
        a,b=video_hash(src),video_hash(temp)
        assert a==b
        assert hashlib.sha256(dst.read_bytes()).hexdigest()==rec['sha256']
        temp.replace(dst)
        report.append({'file':dst.name,'previous_picture':a,'final_picture':b})
        print('Picture unchanged',a,flush=True)
    Path('qa/picture-check.json').write_text(json.dumps(report,indent=2))
if __name__=='__main__':
    commit()
