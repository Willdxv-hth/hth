"""Original bell, string and snow foley score. Run after render.py."""
import subprocess
import numpy as np

rate = 44100
mix = np.zeros((28*rate,2))
rng = np.random.default_rng(25)

def add(at,sound,pan=0):
    start = round(at*rate)
    body = mix[start:start+len(sound)]
    body += sound[:len(body),None] * np.array([1-pan,1+pan])

def note(at,key,volume,pad=False):
    t = np.arange(rate*4)/rate
    p = 2*np.pi*440*2**((key-69)/12)*t
    if pad:
        env = np.minimum(1,t*1.8)*np.exp(-.6*t)*np.minimum(1,4-t)
        wave = sum(np.sin(p*d) for d in (.996,1.004,1))*.33+.18*np.sin(2*p)
    else:
        env = np.minimum(1,t*95)*np.exp(-1.7*t)
        wave = np.sin(p)+.36*np.sin(2*p)*np.exp(-2*t)+.14*np.sin(3.01*p)
    for delay,gain,pan in [(0,1,.1),(.23,.23,-.45),(.45,.13,.5)]:
        add(at+delay,wave*env*volume*gain,pan)

def crunch(at,length,volume):
    t = np.arange(round(length*rate))/rate
    noise = np.convolve(rng.normal(size=len(t)),np.ones(19)/4.4,'same')
    add(at,volume*noise*(1-t/length)**3*np.minimum(1,t*100))

for i in range(21):
    crunch(.24+i*.25,.17,.043)
for i in range(12):
    crunch(9+i/3,.22,.041)
crunch(5.27,.57,.075)
crunch(5.88,.86,.17)
crunch(6.54,.25,.067)
crunch(8.38,.58,.048)
crunch(13.57,.28,.06)
for i in range(9):
    crunch(19.1+i*.39,.7,.021)
    add(19.1+i*.39,np.sin(np.arange(rate)*.009)*np.exp(-np.arange(rate)/5300)*.065)

# Leave the fall exposed before the opening motif returns an octave higher.
for at,chord in [(0,[38,50,57,65]),(2.6,[34,46,53,62]),(8.5,[41,48,57,60]),
                 (11,[36,48,55,64]),(13.6,[34,46,53,62]),(15.8,[36,48,55,60]),
                 (17.7,[41,48,57,65]),(19.5,[40,48,55,64]),(21.3,[34,46,53,62]),(23.4,[41,48,57,60,65])]:
    for i,key in enumerate(chord):
        note(at+i*.055,key,.065 if at<17 else .094,True)
for at,key in [(0.4,69),(1,72),(1.7,77),(2.8,76),(3.5,72),(4.25,69),(7.9,60),
               (8.6,65),(9.23,69),(9.85,72),(11.1,67),(12.1,64),(13.6,65),
               (14.4,77),(14.7,81),(15.3,84),(16.2,79),(17.78,81),(18.23,84),
               (18.68,89),(19.58,88),(20.03,84),(20.48,81),(21.38,82),(21.83,81),
               (22.28,79),(23.43,77),(23.57,72),(24.19,89)]:
    note(at,key,.11)
mix *= np.clip((28-np.arange(len(mix))/rate)/1.5,0,1)[:,None]
subprocess.run(['ffmpeg','-loglevel','error','-y','-i','/tmp/film.mp4','-f','f32le','-ar',str(rate),'-ac','2',
    '-i','-','-c:v','copy','-c:a','aac','-b:a','160k','-movflags','+faststart','public/last-present.mp4'],
    input=(mix*.92/np.max(np.abs(mix))).astype('<f4').tobytes(),check=True)
