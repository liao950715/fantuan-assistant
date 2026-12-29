// 飯糰角色：身體、海苔、五官（眼睛／嘴巴／旁邊的小記號）分開，方便換表情和做動作
// Oni.svg(class, mood) 產生一隻；Oni.set(svg, mood) 換表情。大小交給 CSS 決定。
(function(){
  // 圓潤的三角飯糰：頭頂是圓弧不是尖角；頂端偏左一點，左右兩邊弧度不一樣
  const BODY='M49.5 11.5C63 11 71.4 21.6 78.2 33C85 44.6 92.4 57.6 92.4 71C92.4 86.4 79.6 93 50.5 93C21.4 93 7.6 86.8 7.6 71.6C7.6 58 14.6 45.6 21.6 33.6C28.6 21.6 36.4 12 49.5 11.5Z';
  // 海苔：上面圓角、下緣貼著身體（外框會蓋住接縫）
  const NORI='M28.4 91.4L29.9 64.4Q30.4 59.2 35.6 58.9L64.6 58.5Q69.7 58.7 70.2 63.9L71.9 91.2Q50 94.6 28.4 91.4Z';
  const dot=(x,y,r=2.7)=>`<circle class="dot" cx="${x}" cy="${y}" r="${r}"/>`;
  const p=d=>`<path d="${d}"/>`;
  const EYES=dot(40.6,45)+dot(59.6,44.4);              // 兩點，右眼高一點點
  const TICKS=p('M79 6.5L83 0')+p('M84.5 12.5L91 8.6')+p('M86 20.5L93.5 19.8');
  const F={
    neutral:  {e:EYES, m:p('M45.4 53.4L54.8 53.1')},                         // 面無表情：兩點一線
    smile:    {e:EYES, m:p('M43.6 51.2Q50 57.6 56.8 50.8')},                  // 微笑
    think:    {e:dot(42.6,43.6)+dot(61.2,43), m:p('M47.4 54.2L54.6 52.8'), a:dot(81.5,22,1.6)+dot(87,15.5,2.1)},  // 思考
    confused: {e:dot(40.6,44)+dot(59.8,46.2), m:p('M44.6 54.2q2.5-2.3 5 0t5 0')},                         // 困惑
    surprised:{e:dot(40.6,44.2)+dot(59.6,43.8), m:'<circle cx="50.2" cy="54" r="3.3"/>', a:TICKS},        // 驚訝
    sleep:    {e:p('M36.6 45q4.1 4 8.2 0')+p('M55.6 44.6q4.1 4 8.2 0'), m:p('M47.6 54.2L52.6 54.2'),
               a:p('M76 16.5h5l-5 5.6h5')+p('M84.5 6h6.6l-6.6 7.4h6.6')},                                  // 睡眠
    nervous:  {e:EYES, m:p('M42.4 54.4q1.9-2.6 3.8 0t3.8 0t3.8 0t3.8 0'), a:p('M79 14.5q2.4-3.6 4.8 0t4.8 0t4.8 0')}, // 緊張
    happy:    {e:p('M36.8 46.6q4-5 8 0')+p('M55.4 46q4-5 8 0'), m:p('M43 51.6Q50 59 57.2 51.4')},          // 開心
    helpless: {e:p('M37.4 45L44.4 45.9')+p('M55.6 45.7L62.6 44.8'), m:p('M46 55Q50.2 52.6 54.2 54.8'),
               a:p('M69.5 36.5q2.4 3.4 0 5.2q-2.4-1.8 0-5.2')},                                               // 無奈
    quirky:   {e:dot(40.6,45)+'<circle cx="59.8" cy="44" r="3.6"/>', m:p('M44 53.6L50.2 52.3L56.6 54.8')},  // 古怪
    blank:    {e:dot(39.6,45,1.7)+dot(60.4,45.6,1.7), m:dot(50,55.2,1.5)},                                   // 呆滯
    squint:   {e:p('M38 41.6L44.2 44.9L38 48.2')+p('M62.2 41.4L56 44.7L62.2 48'), m:p('M47 54.2L53.2 54'), a:TICKS} // 瞇眼
  };
  const BLINKS=new Set(['neutral','smile','think','confused','surprised','nervous','quirky','blank']);
  function svg(cls='',mood='neutral'){const f=F[mood]||F.neutral;
    return `<svg class="oni ${cls}" data-m="${mood}" viewBox="-4 -8 108 104" aria-hidden="true" focusable="false"><g class="b">`+
      `<path class="rice" d="${BODY}"/><path class="nori" d="${NORI}"/><path class="edge" d="${BODY}"/>`+
      `<g class="face"><g transform="translate(50 41.5) scale(1.16) translate(-50 -45)"><g class="eyes">${f.e}</g><g class="mouth">${f.m}</g></g><g class="acc">${f.a||''}</g></g></g></svg>`}
  function set(el,mood){const f=F[mood];if(!el||!f||el.dataset.m===mood)return;el.dataset.m=mood;
    el.querySelector('.eyes').innerHTML=f.e;el.querySelector('.mouth').innerHTML=f.m;el.querySelector('.acc').innerHTML=f.a||''}
  window.Oni={svg,set,MOODS:Object.keys(F),canBlink:m=>BLINKS.has(m)};
})();
