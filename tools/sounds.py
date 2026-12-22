"""Small mono cues mixed at build time. No synthesis in the render loop."""
import wave
import numpy as np


def write_effects(out):
    rate = 22050
    for name, duration, low, high in [
        ('turbo', .66, 100, 750), ('nitro', .75, 240, 1450),
        ('shield', .55, 460, 1100), ('launch', .34, 960, 120),
        ('warning', .42, 600, 960), ('cake', .4, 300, 1120),
        ('plunger', .32, 620, 85), ('gum', .3, 185, 660),
        ('swatter', .22, 380, 65), ('chute', .69, 490, 180)
    ]:
        t = np.arange(int(rate*duration))/rate
        u = t/duration
        phase = 2*np.pi*t*(low+.5*(high-low)*u)
        envelope = np.minimum(t*65, 1)*(1-u)**1.3
        if name == 'warning':
            signal = np.sin(phase)*(np.sin(5*np.pi*u)**2)
        elif name in ('plunger', 'gum'):
            signal = np.sin(phase + 3*np.sin(u*19)) * (.68+.28*np.cos(u*14))
        elif name == 'shield':
            signal = (np.sin(phase)+np.sin(phase*1.5)+np.sin(phase*2.01))/3
        else:
            noise = np.random.default_rng(42).standard_normal(len(t))
            wind = np.convolve(noise, np.ones(7)/7, mode='same')
            signal = .48*np.sin(phase)+.18*np.sin(phase*2)+wind
        audio = np.clip(envelope*signal, -1, 1)
        with wave.open(str(out/(name+'.wav')), 'wb') as f:
            f.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
            f.writeframes((audio*26000).astype('<i2').tobytes())
