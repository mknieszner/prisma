'use strict';

// Scenes of the search exercise. Every animation derives its position from a narration cue.
const training = (() => {
  const icon = {
    search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
    sparkle: '<path d="M10 3c0 6 3 9 9 9-6 0-9 3-9 9 0-6-3-9-9-9 6 0 9-3 9-9Zm9-2v6m-3-3h6"/>',
    terminal: '<path d="m4 6 6 6-6 6m9 0h8"/>',
    ok: '<path d="m4 12 5 5L20 6"/>',
    fail: '<path d="m6 6 12 12M6 18 18 6"/>',
    arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>'
  };
  const glyph = name => `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">${icon[name]}</svg>`;
  const scene = (style,title,body) => `<div class="lab ${style}"><h3>${title}</h3>${body}</div>`;
  const prompt = (cue,text) => `<div class="ask"><b>${glyph('sparkle')}Copilot Chat</b>
    <p data-type="${cue}">${text}</p></div>`;
  function highlight(line) {
    return line.replaceAll('>','&gt;').replace(/'[^']+'|\b(?:export|function|const|let|async|await|return|if)\b|!==|\+\+|\b0\b|\b\w+(?=\()/g,
      token => `<span class="${token[0]==="'" ? 'string' : line.includes(token+'(') ? 'call' : 'keyword'}">${token}</span>`);
  }
  function editor(file,lines) {
    return `<div class="ide"><div class="filename"><b>JS</b>${file}</div>
      ${lines.map(([text,cue],i)=>`<div class="line" ${cue!=null ? `data-focus="${cue}"` : ''}>
        <i>${i+1}</i><code>${highlight(text)}</code></div>`).join('')}</div>`;
  }
  function source(fix) {
    const lines=[
      ['export function createSearch(find, show) {'],
      ['  return async query => {'],
      ['    const result = await find(query);',fix?null:1],
      ['    show(result);',fix?null:2],
      ['  };'],['}']
    ];
    if (fix) {
      lines.splice(1,0,['  let latest = 0;',1]);
      lines.splice(3,0,['    const id = ++latest;',1]);
      lines.splice(5,0,['    if (id !== latest) return;',2]);
    }
    return editor('search.mjs',lines);
  }

  // Isometric server with independently illuminated bays and two network lanes.
  const server = `<svg class="server" viewBox="0 0 300 298" aria-hidden="true">
    <defs>
      <linearGradient id="top" x1="0" x2="1" y1="0" y2="1">
        <stop stop-color="#b6a8ff"/><stop offset=".46" stop-color="#6954df"/><stop offset="1" stop-color="#362586"/>
      </linearGradient>
      <linearGradient id="face">
        <stop stop-color="#382979"/><stop offset=".2" stop-color="#211858"/><stop offset="1" stop-color="#4934ab"/>
      </linearGradient>
    </defs>
    ${[2,1,0].map((n)=>`<g transform="translate(0 ${n*58})">
      <path d="M19 69v37q0 7 11 12l111 54q9 5 18 0l111-54q11-5 11-12V69" fill="#231456" stroke="#9583ff" stroke-width="2"/>
      <path d="M19 69v37q0 7 11 12l111 54 9 2v-42Z" fill="url(#face)"/>
      <path d="M28 58 138 6q12-6 24 0l110 52q17 9 0 19l-110 54q-12 6-24 0L28 77q-17-10 0-19Z"
        fill="url(#top)" stroke="#d3cbff" stroke-width="2.4"/>
      <path d="m37 69 113-54 113 54-113 55Z" stroke="#d9cbff" stroke-opacity=".44" stroke-width="1.5" fill="none"/>
      <path d="m42 102 37 18" stroke="${n===1?'#77fce8':'#d7caff'}" stroke-linecap="round" stroke-width="6"/>
      ${[0,1,2].map(j=>`<circle cx="${104+j*11}" cy="${132+j*5.2}" r="2.8" fill="#b9acff"/>`).join('')}
      <path d="M170 145l90-44" stroke="#7861ef" stroke-width="5" stroke-dasharray="3.5 4"/>
    </g>`).join('')}
    <g transform="translate(150,69) scale(1,.5) rotate(-45)" fill="none" stroke="#e1ddff" stroke-width="9">
      <path d="m-20-24-25 24 25 24m40-48 25 24-25 24M8-35-8 35"/>
    </g>
  </svg>`;
  function race(fixed) {
    const events = fixed ? ['Start testu','2 === 2','1 !== 2','Test zaliczony'] :
      ['Zapytanie „Java”','Zapytanie „JavaScript”','Wynik „JavaScript”','Wynik „Java”'];
    return scene('race'+(fixed?' repaired':''),fixed?'Powtórka po <em>poprawce</em>':'Dwa żądania, <em>jedno pole</em>',`
      <div class="network">
        <div class="finder">
          <div class="bar-top"><i></i><i></i><i></i><span>Wyszukiwarka</span></div>
          <div class="query">${glyph('search')}<b></b><i></i></div>
          <div class="hit"><span></span><b></b></div>
        </div>
        <div class="wires">
          ${[1,2].map(n=>`<div class="wire wire-${n}"><span class="wire-label">${n===1?'Java':'JavaScript'}</span>
            <div class="track"><i></i></div><b class="packet">${n}</b></div>`).join('')}
          ${fixed?`<div class="shield">${glyph('fail')}</div>`:''}
        </div>
        <div class="machine">${server}</div>
      </div>
      <div class="trace">
        ${events.map((value,i)=>`<div>${fixed ? '' : `<small>${[0,80,180,420][i]} ms</small>`}<b>${value}</b></div>`).join('')}
      </div>`);
  }

  const terminal = `<div class="terminal-line">${glyph('terminal')}<code data-type="0">node --test search.test.mjs</code></div>`;
  const scenes = [
    () => `<div class="cover"><div class="cover-label">JavaScript</div>
    <h3>GitHub<br><em>Copilot</em></h3><p>Jak wykryć wyścig<br>żądań w wyszukiwarce?</p></div>`,
    () => race(false),
    () => scene('analysis','Co dzieje się po <em>await</em>?',`
      <div class="desk">
        ${source(false)}
        <div class="dialog">
          ${prompt(0,'Odpowiedź 2 wraca przed 1. Prześledź oba wywołania. Kiedy wykona się show?')}
          <div class="writes" data-at="2"><code>show('JavaScript')</code>
            <code data-at="2" data-lag="2.3">show('Java')</code></div>
        </div>
      </div>`),
    () => scene('promises','Test <em>bez czekania</em> na sieć',`
      <div class="desk">
        <div class="dialog">
          ${prompt(0,'Napisz test w node:test. Zwróć odpowiedź 2 przed 1. Bez sieci i opóźnień.')}
          <div class="bindings" data-at="2"><code>Java       → a.promise</code><code>JavaScript → b.promise</code></div>
          <div class="order" data-at="3"><b>2</b>${glyph('arrow')}<b>1</b></div>
        </div>
        ${editor('search.test.mjs',[
          ['const a = Promise.withResolvers();',2],['const b = Promise.withResolvers();',2],
          ["const first = search('Java');"],["const second = search('JavaScript');"],
          ["b.resolve('JavaScript');",3],['await second;',3],
          ["a.resolve('Java');",4],['await first;',4]
        ])}
      </div>`),
    () => scene('failure','Co zapisała <em>wyszukiwarka</em>?',`
      <div class="outcome">
        <div class="console">
          ${terminal}
          <div class="expect"><small>Oczekiwano</small><code>['JavaScript']</code></div>
          <div class="actual" data-at="2"><small>Otrzymano</small><code>['JavaScript', <span>'Java'</span>]</code></div>
        </div>
        <div class="stack">
          ${[['JS','JavaScript'],['J','Java']].map(([key,title],i)=>`
            <div class="sheet sheet-${i}"><strong>${key}</strong><div><small>${i ? "Zapis 02" : "Oczekiwany"}</small><b>${title}</b></div>
              ${glyph(i?'fail':'ok')}</div>`).join('')}
          <div class="failure-note" data-at="3">${glyph('fail')} Jeden zapis za dużo</div>
        </div>
      </div>`),
    () => scene('patch','Jak <em>pominąć</em> starszą odpowiedź?',`
      <div class="desk">
        ${source(true)}
        <div class="dialog">
          ${prompt(0,'Pokaż tylko wynik ostatniego żądania. Popraw funkcję. Zostaw test bez zmian.')}
          <div class="guard" data-at="2"><code>1 <span>!==</span> 2</code><b data-at="3">${glyph('arrow')} return</b></div>
        </div>
      </div>`),
    () => race(true),
    () => scene('challenge','Którą odpowiedź <em>pokażesz</em>?',`
      <div class="question"><span>Wysłano</span><b><span>1</span>${glyph('arrow')}<span>2</span>${glyph('arrow')}3</b></div>
      <div class="sequence">
        <div class="rail-line"></div>
        ${[1,2,3].map(n=>`<div class="token" data-number="${n}">
          <div class="wafer"><b>${n}</b><i>${glyph(n===3?'ok':'fail')}</i></div></div>`).join('')}
      </div>
      <div class="solution"><b></b><span></span></div>`)
  ];

  const clamp = t=>Math.max(0,Math.min(1,t));
  const ease = t=>(1-Math.cos(Math.PI*clamp(t)))/2;
  const text = (node,value)=>{ if(node.textContent!==value) node.textContent=value; };

  // Cue offsets, including those for the simulated network, use the audio clock.
  // This keeps pauses, seeks, playback speed changes and reduced motion deterministic.
  function animate(stage,index,chapter) {
    const find = sel=>stage.querySelector(sel);
    const all = sel=>Array.from(stage.querySelectorAll(sel));
    const starts = chapter.cues.map(c=>c[0]-chapter.start);
    stage.style.opacity = 1;
    const lab = find('.lab');
    const reveals = all('[data-at]').map(node=>[node,starts[node.dataset.at]+Number(node.dataset.lag||0)]);
    const typing = all('[data-type]').map(node=>[node,node.textContent,starts[node.dataset.type],index===4?1.32:3.1]);
    const lines = all('[data-focus]');
    const step = (x,reduced)=>reduced ? Number(x>=0) : ease(x);
    const effects = {
      1:()=>playRace(false), 3:playTest, 4:playFailure, 6:()=>playRace(true), 7:playQuiz
    };
    const effect = effects[index]?.();
    return frame=>{
      const t=frame.localTime, reduced=frame.reduced;
      const move=(start,duration)=>step((t-start)/duration,reduced);
      if (lab.dataset.phase !== String(frame.cue)) lab.dataset.phase = frame.cue;
      lab.style.setProperty('--shift',reduced ? 0 : frame.progress.toFixed(4));
      lab.style.setProperty('--entry',reduced ? 1 : (1-(1-clamp(t/.65))**3).toFixed(4));
      for (const [node,start] of reveals) {
        const progress=move(start-.1,.5);
        node.style.opacity=progress;
        node.style.translate='0 '+(1-progress)*1.15+'cqw';
      }
      for (const [node,value,start,duration] of typing) {
        const amount = reduced ? Number(t>=start) : clamp((t-start)/duration);
        text(node,value.slice(0,Math.floor(value.length*amount)));
        node.classList.toggle('typing',!reduced && amount<1);
      }
      let focus = frame.cue;
      if (index===3 && t>starts[3]+2) focus=4;
      if (index===5 && frame.cue===3) focus=2;
      for(const line of lines) line.classList.toggle('active',Number(line.dataset.focus)===focus);
      effect?.(move,t,reduced);
    };

    function playRace(fixed) {
      const field=find('.query b'), card=find('.hit'), result=find('.hit b'), tile=find('.hit span');
      const shield=find('.shield'), machine=find('.machine');
      const milestones=all('.trace > div');
      const routes=all('.wire').map(w=>[w,w.querySelector('.packet'),w.querySelector('.track i')]);
      const dispatch=fixed ? [.1,.79] : [2.4,starts[1]+1.15];
      const receive=fixed ? [starts[2]+1.1,starts[1]+1.9] : [starts[3]+1.48,starts[2]+1.54];
      const times=fixed ? [0,receive[1],receive[0],starts[3]] : [...dispatch,receive[1],receive[0]];
      return (move,t,reduced)=>{
        const value=fixed ? 'JavaScript' : 'Java'.slice(0,Math.ceil(4*move(.14,1.4)))+
          'Script'.slice(0,Math.ceil(6*move(starts[1]-.12,1.18)));
        text(field,value);
        const stale=t>=receive[0], ready=t>=receive[1], wrong=!fixed && stale;
        const shown=wrong ? 'Java' : ready ? 'JavaScript' : 'Szukam…';
        text(result,shown);
        text(tile,wrong?'J':ready?'JS':'···');
        card.classList.toggle('filled',ready);
        card.classList.toggle('wrong',wrong);
        machine.style.translate='0 '+(reduced?0:Math.sin(t*1.65)*.42)+'cqw';
        if (shield) shield.style.opacity=move(receive[0]-.62,.33);
        routes.forEach(([wire,packet,beam],i)=>{
          const enter=dispatch[i], end=receive[i], outDuration=fixed ? .88 : 1.55, backDuration=fixed?1.54:2.1;
          const out=move(enter,outDuration), back=move(end-backDuration,backDuration);
          const x=out*(1-back)*.92;
          wire.style.setProperty('--level',t<enter ? .28 : t<end ? 1 : .64);
          packet.style.left=(x*100)+'%';
          packet.style.opacity=move(enter,.17)*(1-move(end,.32));
          beam.style.transform='scaleX('+x+')';
        });
        milestones.forEach((node,i)=>{
          node.classList.toggle('reached',t>=times[i]);
          node.style.setProperty('--reveal',move(times[i],.35));
        });
      };
    }
    function playTest() {
      const controls=all('.order b');
      return move=>controls.forEach((node,i)=>{
        const p=move(starts[3]+2*i,.42);
        node.style.setProperty('--released',p);
      });
    }
    function playFailure() {
      const sheets=all('.sheet');
      const label=find('.sheet-0 small');
      return (move,t)=>{
        text(label,t>=starts[2] ? 'Zapis 01' : 'Oczekiwany');
        const extra=move(starts[2]+1.55,.7);
        sheets[0].style.translate='0 '+(-4.3*extra)+'cqw';
        sheets[1].style.opacity=extra;
        sheets[1].style.translate='0 '+(extra*6.2-4.3*(1-extra))+'cqw';
      };
    }
    function playQuiz() {
      const [first,second]=all('.question b span');
      const cards=all('.token'), label=find('.question span'), verdict=find('.solution b'), detail=find('.solution span');
      return (move,t,reduced)=>{
        const swapped=t>=starts[1], solved=t>=starts[2], final=t>=starts[3];
        const shuffle=move(starts[1]+.3,1.3);
        text(label,swapped?'Wróciły':'Wysłano');
        text(first,swapped?'2':'1');
        text(second,swapped?'1':'2');
        cards.forEach((card,i)=>{
          const reveal=move(starts[2]-.1+i*.12,.58);
          const amount=move(.15+i*.36,.48);
          const sign=[1,-1,0][i];
          const y=sign*5.2*Math.sin(Math.PI*shuffle);
          card.style.opacity=.2+.8*amount;
          card.style.translate=(sign*shuffle*22)+'cqw '+(y+2*(1-amount))+'cqw';
          card.style.setProperty('--answer',reveal);
          card.style.setProperty('--float',reduced?0:Math.sin(t*1.8+i*1.2)*.38);
        });
        text(verdict,solved?'Tylko odpowiedź 3':swapped?'Który wynik zobaczy użytkownik?':'Trzy żądania w jednej wyszukiwarce');
        text(detail,final?'Do tego czasu lista wyników pozostaje pusta.':solved?'Trzecie żądanie wysłano jako ostatnie.':'');
        lab.classList.toggle('solved',solved);
      };
    }
  }
  return {markup:index=>scenes[index](),animate};
})();
