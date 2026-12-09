"""Render original dry desk Foley, mono PCM. Python 3 standard library."""
from math import exp, pi, sin
from pathlib import Path
from random import Random
from struct import pack
import wave

rate = 24000
out = Path(__file__).resolve().parents[2] / 'public/office'
# (onset, decay, high-pass cutoff, low-pass cutoff, mix) for each contact.
patterns = {
    'punch': [(0,.017,190,2100,.8),(.034,.013,800,3600,.52),(.079,.011,470,1900,.3)],
    'stamp': [(0,.028,100,1350,.95),(.014,.017,680,2700,.36)],
    'click': [(0,.005,1300,6200,.67),(.012,.004,950,4000,.28)],
    'slide': [(0,.042,820,3900,.41),(.035,.048,1400,5300,.49),(.080,.032,600,2600,.32)],
    'ratchet': [(i*.026,.008,620+i*75,4100,.55-i*.06) for i in range(5)]
}
for seed,(name, contacts) in enumerate(patterns.items()):
    rng = Random(2130+seed)
    pcm = [0.] * int(rate*max(start+5*decay for start,decay,*_ in contacts)+2)
    for start,decay,low,high,level in contacts:
        bass = band = 0.
        for i in range(int(5*decay*rate)):
            t = i/rate
            white = rng.uniform(-1,1)
            bass += (1-exp(-2*pi*low/rate))*(white-bass)
            band += (1-exp(-2*pi*high/rate))*(white-bass-band)
            attack = min(1,t/(.011 if name=='slide' else .0008))
            thud = .38*sin(2*pi*(88 if name=='stamp' else 117)*t)*exp(-t/.009)
            pcm[int(rate*start)+i] += level*attack*(band*exp(-t/decay)+thud)
    with wave.open(str(out/(name+'.wav')), 'wb') as f:
        f.setparams((1,2,rate,0,'NONE','not compressed'))
        f.writeframes(b''.join(pack('<h', int(29000*x)) for x in pcm))
