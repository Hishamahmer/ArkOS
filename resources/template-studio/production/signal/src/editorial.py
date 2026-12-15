from pathlib import Path
FPS=60
N=2268
title='The Sound of a Circle'
slug='The-Sound-of-a-Circle'
# integer entry frame, recorded take, end frame, accessible caption
lines=[
(2,0,91,'What does a circle sound like?'),
(94,None,176,'[Voyager’s first picture signal]'),
(177,1,222,'Like that.'),
(224,2,400,'You’re hearing the first picture\non Voyager’s Golden Record.'),
(404,3,617,'In 1977, NASA sent two of these\ninto space.'),
(637,4,728,'Now imagine you find one.'),
(737,5,812,'Where do you even start?'),
(819,6,899,'They drew you a manual.'),
(904,7,969,'Put the needle here.'),
(990,8,1164,'One full turn every 3.6 seconds.'),
(1189,9,1404,'Now, split that sound into\n512 vertical lines.'),
(1409,10,1497,'Lay them side by side.'),
(1515,18,1581,'Wait. An oval?'),
(1594,12,1654,'Check the cover.'),
(1667,13,1760,'It’s supposed to be a circle.'),
(1786,14,1876,'Stretch it until it fits.'),
(1892,15,2068,'Now you know the proportions\nof every picture we sent.'),
(2092,19,2220,'All from the sound of a circle.')]
def stamp(i):
    mm,ms=divmod(round(i*1000/FPS),60000)
    ss,ms=divmod(ms,1000)
    return f'00:{mm:02}:{ss:02},{ms:03}'
def subs():return '\n'.join(f'{j+1}\n{stamp(a)} --> {stamp(b)}\n{c}\n' for j,(a,k,b,c) in enumerate(lines))
if __name__=='__main__':
    import numpy as np,soundfile as sf
    y=np.zeros(N*400)
    for a,k,b,s in lines:
        if k is None:continue
        u,r=sf.read('assets/voice/b%d.wav'%k)
        assert r==24000
        u[:120]*=np.linspace(0,1,120);u[-240:]*=np.linspace(1,0,240)
        y[a*400:a*400+len(u)]+=u*.081/(1e-8+np.std(u))
    sf.write('audio/dialog.wav',y,24000,subtype='PCM_24')
    Path('FINAL/'+slug+'.en.srt').write_text(subs(),encoding='utf-8')
