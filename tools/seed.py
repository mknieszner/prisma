"""Regenerate the narration for demo/show.json with the bundled voice runtime."""
from pathlib import Path
import wave, json
from piper_tts import PiperVoice

root = Path(__file__).resolve().parents[1]
voice = PiperVoice.load(str(root / '.runtime/voice/pl_PL-darkman-medium.onnx'))
res = root / 'src/main/resources'
(res / 'recordings').mkdir(exist_ok=True)
for i, chapter in enumerate(json.loads((res / 'demo' / 'show.json').read_text('utf8'))['chapters']):
    with wave.open(str(res / f'recordings/{i}.wav'), 'wb') as stream:
        voice.synthesize_wav(chapter['narration'], stream)
