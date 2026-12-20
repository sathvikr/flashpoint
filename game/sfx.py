"""Build the self-contained game sound bank. Run with Python 3, NumPy and
ffmpeg (either on PATH, set via FFMPEG, or installed through imageio-ffmpeg).
No external samples or network needed. All instruments and effects synthesized here.
"""
from pathlib import Path
import base64, json, os, shutil, subprocess, tempfile
import numpy as np

FFMPEG = os.getenv("FFMPEG") or shutil.which("ffmpeg")
if not FFMPEG:
    import imageio_ffmpeg
    FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
OUT = Path(__file__).parent / 'sounds'
OUT.mkdir(exist_ok=True)
RATE = 32000
tau = 2*np.pi
rng = np.random.default_rng(39261)
U, E, S = rng.uniform, np.exp, np.sin
bank = {}

def times(d): return np.arange(round(d*RATE)) / RATE
def osc(f,phase=0): return S(np.cumsum(f) * (tau/RATE) + phase)
def ease(v):
    x = np.clip(v,0,1)
    return x*x*(3-2*x)
def env(t,a=.002,r=.015): return ease(t/a)*ease((t[-1]-t)/r)
def decay(t,d,a=.001): return env(t,a)*E(-t/d)
def hz(n): return 440*2**((n-69)/12)
def noise(t,lo,hi):
    n = len(t)
    f = np.fft.rfftfreq(n,1/RATE)
    bands = ((1+(f/hi)**6)*(1+(lo/(f+.01))**6))**-.5
    y = np.fft.irfft(np.fft.rfft(rng.normal(size=n))*bands,n)
    return y / (np.std(y)+1e-6)
def fftconv(x,impulse):
    n = 1<<(len(x)+len(impulse)-2).bit_length()
    return np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(impulse,n),n)[:len(x)]

class Track:
    def __init__(self,name,duration,loop=False):
        self.name, self.loop, self.duration = name, loop, duration
        self.n = round(duration*RATE)
        self.bus, self.send = np.zeros((2,2,self.n))

    def add(self,at,x,v=1,p=0,rv=.23):
        start = round(at*RATE)
        gains = np.sqrt(.5+.5*np.array([-1,1])[:,None]*p)
        y = v*x*gains
        if self.loop:
            start %= self.n
            if start+len(x)>self.n:
                left = self.n-start
                self.bus[:,:len(x)-left] += y[:,left:]
                self.send[:,:len(x)-left] += rv*y[:,left:]
                y = y[:,:left]
        elif start<0:
            y = y[:,-start:]
            start = 0
        length = min(self.n-start,y.shape[1])
        if length>0:
            self.bus[:,start:start+length] += y[:,:length]
            self.send[:,start:start+length] += rv*y[:,:length]

    def finish(self,target=.13,room=.3):
        for j in (0,1):
            t = times(min(self.duration*.85,room*5))
            ir = (noise(t,180,5700)*E(-1.45*t/room) + noise(t,100,2000)*E(-t/room))*ease((t-.021)/.022)
            ir *= .71/(np.linalg.norm(ir)+1e-6)
            for at in (.019,.047,.081,.154):
                idx = round((at+U(-.004,.004))*RATE)
                if idx<len(ir): ir[idx] += U(-.44,.44)
            x = self.send[j]*.8+self.send[1-j]*.2
            if self.loop: x = np.r_[x[-len(ir):],x]
            self.bus[j] += fftconv(x,ir)[-self.n:]
        if not self.loop: self.bus *= env(times(self.duration),.00075,min(.14,self.duration*.28))
        gain = target/(np.sqrt(np.mean(self.bus**2))+1e-6)
        y = .915*np.tanh(self.bus*gain/.915)
        print(self.name, self.duration,'s', 'rms',round(np.sqrt(np.mean(y*y)),3),flush=True)
        with tempfile.TemporaryDirectory() as td:
            mp3 = Path(td)/(self.name+'.mp3')
            cmd = [FFMPEG,'-loglevel','error','-f','s16le','-ar',str(RATE),'-ac','2','-i','pipe:0',
                   '-codec:a','libmp3lame','-b:a','160k' if self.loop else '128k',str(mp3)]
            subprocess.run(cmd,input=(32767*y.T).astype('<i2').tobytes(),check=True)
            bank[self.name] = [self.duration,base64.b64encode(mp3.read_bytes()).decode('ascii')]

def drum(f=64,rim=.27):
    t = times(.94)
    x = tau*f*(t+.019*(1-E(-41*t)))
    y = sum(a*S(x*r)*decay(t,d) for r,a,d in [(1,.98,.19),(1.51,.5,.138),(2.46,.2,.09),(4.62,.11,.038)])
    y += .42*noise(t,80,288)*decay(t,.12) + rim*noise(t,960,5200)*decay(t,.028)
    y += .64*S(tau*(43*t+1.8*(1-E(-52*t))))*decay(t,.188)
    return np.tanh(y*1.27)

def chime(f,d,metal=.43):
    t = times(5*d)
    return sum(v*S(tau*f*r*(t+.00031*(1-E(-44*t))))*decay(t,d/(.7+.3*r),.0018)
               for r,v in [(1,1),(1.003,.39),(2.01,.34),(2.72,metal),(4.15,.51*metal),(6.29,.2*metal)] if f*r<15000)

def rush(d,bright=1,rise=False):
    t = times(d)
    u = t/d
    v = (.18+1.43*E(-((u-.39)*4.91)**2)) if not rise else (.13+1.51*u)
    s = times(d*2)
    x = noise(s,70*bright,300*bright)+.51*noise(s,220*bright,2180*bright)+.21*noise(s,1560*bright,6450*bright)
    y = np.interp(np.cumsum(v),np.arange(len(s)),x)
    curve = E(-((u-.39)*5)**2) if not rise else u**1.66
    return y*curve*env(t,.003,.012)

def crush(d=.67):
    t = times(d)
    x = S(tau*(54*t+4.33*(1-E(-58*t))))*decay(t,.164)
    x += .7*noise(t,110,571)*decay(t,.107)+.62*noise(t,770,5900)*decay(t,.027)
    x += .28*noise(t,2900,11980)*decay(t,.041,.004)
    return np.tanh(x*1.45)

def grit(z,d,level,count):
    for _ in range(count):
        x = U(0,1)**1.44
        t = times(.115)
        f = U(440,4100)
        y = noise(t,f*.54,f*1.65)*decay(t,U(.003,.018))
        z.add(x*d,y,level*U(.41,.88)*(1-x*.77),U(-.75,.75))

def effects():
    z = Track('move',.21)
    z.add(0,rush(.127,2.3),.5)
    z.add(.012,chime(987.76,.042,.1),.37)
    z.finish(.078)
    z = Track('select',.68)
    z.add(-.015,rush(.2,1.6),.66)
    z.add(.018,drum(103),.66)
    z.add(.018,chime(880,.204),.44,-.12)
    z.add(.07,chime(1318,.15),.36,.16)
    z.finish(.119)
    z = Track('back',.38)
    z.add(.01,rush(.23,1.22),.48)
    z.add(.018,chime(659,.063),.39)
    z.add(.074,chime(440,.09),.42)
    z.finish(.087)
    z = Track('round',1.82)
    z.add(.015,drum(48),.72)
    z.add(.001,chime(220,.52,.65),.52,.1,.5)
    z.add(.017,chime(1318,.35),.14,-.2,.6)
    z.add(.002,rush(.41,2,.1),.15)
    z.add(.405,crush(.82),.69)
    z.add(.41,chime(880,.34),.29,-.1,.65)
    z.finish(.159,.46)
    z = Track('hit',.49)
    z.add(.001,crush(),1)
    z.add(.036,noise(times(.18),540,3300)*decay(times(.18),.026),.5)
    z.finish(.182,.125)
    z = Track('heavy',.95)
    z.add(.001,crush(),.89)
    z.add(.045,drum(52),.96)
    z.add(.094,crush(),.53,-.13,.4)
    grit(z,.26,.36,16)
    z.finish(.182)
    z = Track('block',.71)
    z.add(0,crush()*.65,.62)
    z.add(.003,chime(922,.19,.76),.5)
    z.add(.014,chime(1143,.094,.86),.42)
    z.finish(.129,.215)
    z = Track('dash',.42)
    z.add(-.023,rush(.286,.87),.68,np.linspace(-.31,.32,round(.286*RATE)))
    grit(z,.21,.31,23)
    z.finish(.131,.16)
    z = Track('jump',.48)
    t = times(.37)
    z.add(0,rush(.32,1.37),.54)
    z.add(.004,osc(92+615*t)*decay(t,.085,.013),.26)
    z.add(.003,drum(134),.21)
    z.finish(.099,.13)
    z = Track('land',.43)
    z.add(0,drum(96)*decay(times(.94),.15),.65)
    grit(z,.2,.31,28)
    z.finish(.118,.15)
    z = Track('swing',.29)
    z.add(-.024,rush(.246,.96),.65)
    z.add(-.008,rush(.174,2.46),.32)
    z.finish(.121,.125)
    z = Track('kunai',.71)
    z.add(0,rush(.19,2),.71)
    z.add(.022,chime(1552,.12,.4),.3)
    t = times(.58)
    x = osc(1560-1410*t+139*S(tau*11*t))+.61*noise(t,1050,4310)
    z.add(.036,x*(.59+.41*S(tau*11*t))*env(t,.034,.3),.17)
    z.finish(.109,.151)
    z = Track('charge',1.04)
    t = times(1)
    for p in [-1,1]:
        wave = S(p*tau*(4*t+3*t**2))
        x = .84*noise(t,180,1410)+.25*noise(t,1590,7900)
        x += .61*osc((190+526*t)*(1+.17*wave)) + .255*osc((820+870*t)*(1+.071*wave))
        x += .87*osc((42+63*t)*(1+.073*wave))
        z.add(.001,x*env(t,.33,.19)*(.71+.28*wave),.44,.74*wave,.34)
    z.finish(.165,.23)
    z = Track('warp',.66)
    t = times(.46)
    z.add(-.073,rush(.215,2.29),.58)
    x = S(tau*(2490*t-1250*t*t)+1.8*S(tau*1291*t))*decay(t,.031)
    x += osc(261+1678*E(-29*t))*decay(t,.066)+.91*noise(t,4200,12400)*decay(t,.046)
    z.add(.027,x,.43,.06,.5)
    z.add(.023,S(tau*(54*t+1.6*(1-E(-77*t))))*decay(t,.126),.8)
    z.add(.064,rush(.24,1.54),.54)
    z.add(.023,chime(1568,.18),.124)
    z.finish(.144,.21)
    z = Track('blast',1.65)
    t = times(1.58)
    z.add(.001,crush(),.91)
    z.add(.017,osc(38+95*E(-9*t))*decay(t,.46,.023),1.02)
    for p in [-.77,.77]:
        x = noise(t,40,189)*decay(t,.42,.016)+.63*noise(t,240,1630)*decay(t,.28)
        x += noise(t,20,74)*decay(t,.57,.051)+.26*noise(t,1930,11000)*decay(t,.16)
        z.add(.004,np.tanh(x*1.33),.89,p,.49)
    grit(z,.99,.45,82)
    z.add(.139,rush(.91,.66),.38)
    z.finish(.201,.35)
    z = Track('finish',2.81)
    z.add(0,crush(),.72)
    z.add(.017,drum(51),.87)
    z.add(.002,chime(220,.72,.75),.51,0,.64)
    z.add(.008,chime(1318,.48),.182,-.11,.45)
    z.add(0,rush(.485,1.25,True),.29)
    for i,key in enumerate([45,52,57,60,64,71,76]):
        z.add(.393+.056*i,chime(hz(key),.68,.1),.26,.11*(i-3),.72)
    z.add(.394,drum(49),.96)
    z.finish(.149,.49)

def strings(key,dur,short=False):
    """Ensemble strings with independent vibrato, bow and pitch drift."""
    t = times(dur+(.076 if short else .32))
    amp = env(t,.015,.083)*E(-1.12*t/dur) if short else env(t,min(.39,dur*.4),min(dur*.7,.55))
    y = np.zeros_like(t)
    f = hz(key)
    for _ in range(3):
        pitch = f*(1+U(-.005,.005)+.0046*S(tau*U(4.79,6.22)*t+U(0,6))+.002*noise(t,1,9)-.025*E(-47*t))
        ph = np.cumsum(tau/RATE*pitch)+U(0,tau)
        v = np.zeros_like(t)
        for h in range(1,min(15,int(5100/f))):
            v += U(.67,1.29)*(1+.71*E(-((h*f-1091)/446)**2))*S(h*ph+U(0,tau))/h**1.06
        v += .046*noise(t,1650,6190)+.159*noise(t,240,720)*E(-32*t)
        y += amp*v*.53
    return y

def shakuhachi(key,d):
    t = times(d+.24)
    x = tau/RATE*np.cumsum(hz(key)*(1-.062*E(-39*t)+.0057*S(34*t)*ease(4*t)+.0028*noise(t,.54,19)))
    reed = S(x)+.29*S(x*2+.4)+.113*S(x*3+1.2)+.062*S(x*4+.33)
    reed += .09*noise(t,620,2160)+.035*noise(t,1820,5800)
    return reed*env(t,.098,.23)*(.89+.1*noise(t,.5,7))

def pluck(key):
    t = times(2.6)
    y = np.zeros_like(t)
    for ratio in [1,1.003]:
        phase = np.cumsum(tau*hz(key)*ratio/RATE*(1+.023*E(-46*t)+.0034*S(t*31)*ease(t*4)))
        for k,a in enumerate([1,.46,.22,.083,.23,.18,.04,.062],1):
            y += .49*a*S(phase*k*(1+.00018*k*k))*decay(t,.63/(.68+.32*k))
    return y+.36*noise(t,1330,4820)*decay(t,.013)

def bass(key,d):
    t = times(d+.16)
    ph = tau*hz(key)*(t+.00092*(1-E(-32*t)))
    return np.tanh(1.38*S(ph)+.48*S(2*ph)+.33*S(3*ph)+.16*S(5*ph))*env(t,.014,.154)

def menu():
    # Two answering phrases over slow minor ninth chords and a dry koto.
    beat = .8
    z = Track('menu',12*4*beat,True)
    chords = [(33,52,60,71),(29,48,57,64),(36,52,55,62),(31,50,57,67),
              (33,52,60,71),(29,48,57,64),(26,45,53,60),(28,47,57,64),
              (29,48,57,67),(31,50,59,69),(33,52,60,71),(28,47,56,64)]
    for bar,(root,*notes) in enumerate(chords):
        start = bar*4*beat
        z.add(start,bass(root,3.2),.069,0,.22)
        for j,k in enumerate(notes):
            z.add(start-.15+U(-.055,.051),strings(k,3.32),.042,-.52+j*.49,.81)
        for idx,off in enumerate([0,.75,1.5,2.5,3.25]):
            n = [root+24,notes[0]+12,notes[1]+12,notes[2],notes[0]+12][idx]
            z.add(start+off*beat+U(-.013,.014),pluck(n),U(.078,.137),U(-.64,.42),.74)
        if bar in (0,4,8,10):
            z.add(start,chime(hz(root+36),1.46,.6),.085,-.26,.69)
            z.add(start,drum(56,.072),.114,0,.97)
        t = times(5.1)
        z.add(start-.81,noise(t,145,876)*env(t,2.25,2.72),.022,.68*(-1)**bar,.18)
    for b,key,d in [(1,76,1.4),(2.5,79,.45),(3,81,2.1),(6,76,.79),(7,74,.49),(8,72,2.1),
                    (11.5,71,.44),(12,74,1.8),(16,81,2.31),(18.5,83,.37),(19,84,2.22),(22,76,.57),
                    (23,74,1.81),(26,72,.55),(27,69,2.6),(32,72,.83),(33,76,.87),(34,79,1.94),
                    (36.5,81,.71),(37.5,83,.41),(38,79,1.51),(40,76,2.16),(43,72,.61),(44,71,2.25)]:
        z.add(b*beat,shakuhachi(key,d*beat),.136,.19,.97)
    z.finish(.126,.64)

def battle():
    beat = .4
    z = Track('battle',4*beat*24,True)
    roots = [33,33,29,31,33,36,26,28,29,31,33,36,29,26,31,28,33,33,29,31,26,29,28,28]
    chords = {33:(45,52,60,71),29:(41,48,57,64),31:(43,50,59,62),
              36:(48,55,64,67),26:(50,57,65,72),28:(40,47,56,64)}
    kit = [drum(49),drum(57),drum(93),drum(121),drum(136),drum(171)]
    t = times(.311)
    rim = .66*noise(t,1120,5900)*decay(t,.079)+.82*S(tau*(179*t+1.53*(1-E(-64*t))))*decay(t,.117)
    hat = noise(t,5290,13900)*decay(t,.041)
    ost = {}
    for bar,root in enumerate(roots):
        start = bar*4*beat
        chord = chords[root]
        # The second section opens up for flute and drums, followed by a full reprise.
        bridge = 8<=bar<12
        z.add(start,bass(root,1.54),.166)
        for j,n in enumerate(chord):
            z.add(start+U(-.044,.029),strings(n,1.61),.061,.47*(-1)**j,.41)
        for idx,off in enumerate([0,.5,.75,1.25,1.5,2,2.75,3,3.5,3.75]):
            k = [root+12,root+19,root+24,chord[1],root+12,root+12,chord[2],root+24,root+19,chord[1]][idx]
            if bridge and idx%2: continue
            if k not in ost: ost[k] = strings(k,.162,True)
            z.add(start+off*beat+U(-.008,.008),ost[k],.157 if idx in (0,4,5,7) else .116,
                  -.31 if idx%2==0 else .31,.34)
        for idx,off in enumerate([0,1.5,2.75] if bar%2==0 else [0,.75,2,3.5]):
            z.add(start+off*beat,kit[(idx+bar)%2],.31 if bridge else .432,.03,.31)
        for off in (1,3):
            z.add(start+off*beat,rim,.112 if bridge else .206,-.06,.35)
            z.add(start+off*beat,kit[2],.206,.13,.49)
        if not bridge:
            for idx in range(8):
                z.add(start+idx*.5*beat,hat,.028 if idx%2 else .047,.32,.24)
        for off in ([2,2.25,2.5,3,3.25,3.5,3.75] if bar%4==3 else [.5,1.75,2.5]):
            z.add(start+off*beat+U(-.009,.009),kit[int(U(2,5.99))],U(.127,.219),U(-.54,.59),.36)
        if bar%4==0:
            z.add(start-1.05,rush(1.05,1.46,True),.126,-.27,.53)
            t = times(1.61)
            for p in [-.67,.67]:
                z.add(start,noise(t,3650,12490)*decay(t,.39,.008),.081,p,.46)
            z.add(start,chime(hz(root+24),.76,.66),.126,.23,.5)
        if bar>=16:
            z.add(start,strings(chord[2]+12,1.58),.055,-.18,.5)
    # Koto doubled with high strings, flute call in the break.
    lead = [(0,76,1.1),(1.5,79,.3),(2,81,3),(6,76,1.1),(8,77,1.65),(10,76,.5),(11,72,1.25),
            (13,74,1.1),(14.5,71,1.1),(16,69,2),(18.75,72,.63),(19.5,76,2.25),(22,79,1.25),
            (24,77,1.5),(26,74,1.5),(28,71,.83),(29,72,.5),(30,68,1.25)]
    for repeat in [0,64]:
        for off,n,d in lead:
            at = (off+repeat)*beat
            z.add(at,pluck(n),.164,.24,.48)
            z.add(at-.044,strings(n,d*beat),.085,-.19,.59)
    for off,n,d in [(32,72,2.5),(35,76,.83),(36,74,2.5),(39,79,1),(40,81,3),(44,84,2.5),
                    (47,79,.83),(48,77,2),(50.5,76,.84),(52,74,3.45),(56,71,1.6),(58,74,1.6),(60,76,2.95)]:
        z.add(off*beat,shakuhachi(n,d*beat),.18,.12,.78)
        z.add(off*beat,pluck(n-12),.146,-.31,.46)
    z.finish(.177,.34)

if __name__ == '__main__':
    effects()
    menu()
    battle()
    payload = '/* Generated by sfx.py */\nwindow.Sound.loadBank('+json.dumps(bank,separators=(',',':'))+');\n'
    (OUT/'bank.js').write_text(payload)
