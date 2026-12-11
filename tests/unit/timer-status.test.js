import test from 'node:test';
import assert from 'node:assert/strict';
import { onTimerStatus, publishTimerStatus, timerBadgeLabel } from '../../src/ui/timer-status.js';

test('o tempo na barra usa minutos até uma hora e horas depois', () => {
  assert.equal(timerBadgeLabel(0), '00:00');
  assert.equal(timerBadgeLabel(725), '12:05');
  assert.equal(timerBadgeLabel(3599), '59:59');
  assert.equal(timerBadgeLabel(3725), '1h02');
});

test('a barra recebe o estado atual ao se inscrever e só avisa quando algo muda', () => {
  publishTimerStatus(true, true, 10);
  const seen = [];
  const stop = onTimerStatus(next => seen.push(next.label + (next.running ? '' : ' pausado')));
  publishTimerStatus(true, true, 10);
  publishTimerStatus(true, false, 10);
  publishTimerStatus(false, false, 0);
  stop();
  publishTimerStatus(true, true, 99);
  assert.deepEqual(seen, ['00:10', '00:10 pausado', ' pausado']);
});
