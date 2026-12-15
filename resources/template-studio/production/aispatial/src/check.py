"""Read each delivered stream. Build sampled, cut-boundary and credit-only inspection sheets."""
import sys,subprocess,json,cv2,numpy as np,math,os,hashlib
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
cv2.setNumThreads(1)
dest=Path('qa')
def ff(*args):
    r=subprocess.run(['ffmpeg','-hide_banner','-nostdin','-nostats','-threads','3',*args],capture_output=True,check=True)
    return r.stderr.decode('utf8',errors='replace')
def inspect(f,allframes):
    probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
    v,a=probe['streams']
    log=ff('-i',str(f),'-map','0:a:0','-af','silencedetect=noise=-55dB:d=0.08,loudnorm=I=-14:TP=-1.0:LRA=9:print_format=json','-f','null','-')
    (dest/(f.stem+'-meters.txt')).write_text(log,encoding='utf8')
    loud=json.loads(log[log.rfind('{'):log.rfind('}')+1])
    audio=[line for line in log.splitlines() if 'silence_' in line]
    info={'file':f.name,'size_MB':round(f.stat().st_size/1e6,2),'seconds':float(v['duration']),'audio_seconds':float(a['duration']),'video_codec':v['codec_name'],'pixel_format':v['pix_fmt'],'width':v['width'],'height':v['height'],'ratio':v['display_aspect_ratio'] if 'display_aspect_ratio'in v else '9:16','colour':v['color_space'],'fps':v['avg_frame_rate'],'frames':int(v['nb_frames']),'channels':a['channels'],'audio_codec':a['codec_name'],'hz':a['sample_rate'],'kbps':round(int(a['bit_rate'])/1000,2),'lufs':float(loud['input_i']),'dBTP':float(loud['input_tp']),'LRA':float(loud['input_lra']),'quiet_80ms':audio,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
    assert info['frames']==942 and abs(info['seconds']-info['audio_seconds'])<.035
    assert info['fps']=='30/1' and info['width']*16==info['height']*9
    assert info['dBTP']<=-1 and -15.35<info['lufs']<-13.8
    print(f.name,info['frames'],info['lufs'],info['dBTP'],len(audio),'quiet markers',flush=True)
    cap=cv2.VideoCapture(str(f),cv2.CAP_FFMPEG,[cv2.CAP_PROP_N_THREADS,3])
    cuts=[28,44,58,74,84,118,163,202,269,330,376,420,472,525,572,587,619,660,680,699,726,794]
    sample=list(range(0,942,15));edges=[i+j for i in cuts for j in [-3,-1,0,2,5]]
    extra=[8,23,54,63,69,85,97,125,147,155,178,217,222,225,237,252,287,299,318,343,357,367,373,402,419,433,447,458,467,494,513,553,582,608,627,646,658,674,692,715,736,751,769,783,806,826,851,872,885,900,918,929,935,941]
    want=set(sample+edges+extra+[254,924])
    frames={};means=[];diffs=[];prev=None;dupe=[];dark=[];side=[];gray=[]
    credit='made-by' in f.stem
    for i in range(942):
        ok,im=cap.read()
        if not ok:raise ValueError('frame '+str(i))
        if i in want:
            frames[i]=cv2.resize(im,(234,416),interpolation=cv2.INTER_AREA)
        if i==254 and allframes: cv2.imwrite('qa/frame254.jpg',im,[cv2.IMWRITE_JPEG_QUALITY,93])
        if i==924: cv2.imwrite('qa/'+f.stem+'-last.jpg',cv2.resize(im,(450,800),interpolation=cv2.INTER_AREA))
        cur=cv2.resize(im,(108,192),interpolation=cv2.INTER_AREA)
        y=cv2.cvtColor(cur,cv2.COLOR_BGR2GRAY)
        means.append(round(float(y.mean()),2))
        if np.percentile(y,99)<13:dark.append(i)
        diff=float(cv2.absdiff(prev,cur).mean()) if prev is not None else 50
        if diff<.04:dupe.append(i)
        diffs.append(round(diff,3));prev=cur
        if y.min()>=246:gray.append(i)
    cap.release()
    info['read_scope']='every frame + full audio'
    assert all(i>=938 for i in dark+dupe) and not gray, (dark,gray,dupe)
    info.update(black_frames=dark,white_frames=gray,near_duplicate=dupe)
    if allframes:
        info['max_adjacent_change']=max(diffs[1:])
        info['flat_luma_over_255']=[min(means[0:932]),max(means)]
        Path('qa/frame-metrics.json').write_text(json.dumps(dict(mean=means,change=diffs)))
        print('Black / white / repeated:',dark,gray,dupe,flush=True)
        for cut in [0,1,2]:sheet(frames,sample[cut*21:(cut+1)*21],f'watch-{cut+1}',7,194)
        for cut in [0,1]:sheet(frames,edges[cut*55:(cut+1)*55],f'cuts-{cut+1}',10,121)
        sheet(frames,extra,'beat-review',9,145)
    if credit and v['width']==1080:sheet(frames,[840,870,885,900,915,930],'credit-review',6,179)
    return info
def sheet(data,ids,tag,m=7,width=200):
    h=round(width*16/9);h2=h+20;z=Image.new('RGB',(m*width,math.ceil(len(ids)/m)*h2),(22,22,22))
    d=ImageDraw.Draw(z)
    for j,i in enumerate(ids):
        x=j%m*width;y=j//m*h2
        arr=cv2.resize(data[i],(width,h),interpolation=cv2.INTER_AREA)
        z.paste(Image.fromarray(arr[:,:,::-1]),(x,y));d.text((x+4,y+h+1),f'{i:03}  {i/30:.2f}s',fill=(247,205,156))
    z.save('qa/'+tag+'.jpg',quality=94,subsampling=0)
if __name__=='__main__':
    stats=[]
    for f in sorted(Path('FINAL').glob('*.mp4')):
        stats.append(inspect(f,f.name=='AMD-World-Labs_1080p.mp4'))
    (dest/'analysis.json').write_text(json.dumps(stats,indent=2),encoding='utf8')
    print('Reports and review sheets in qa/',flush=True)
