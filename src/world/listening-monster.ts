import { SensorInbox, type SensorBlock } from '../acoustics/sensors';
import { BlindMonster } from '../monster/behavior';
import { dataObject, type Pose } from '../monster/contracts';
import { integerAt } from '../core/validation';
import { CapturePermission } from './capture';

/** World-owned adapter from actual completed sensors to the blind brain.
 * Only copied total-ear samples, own pose and a route reply cross that boundary.
 * Attribution is consumed exclusively by the contact veto. Body motion and
 * pending navigation replies belong to the enclosing encounter coordinator. */
export class ListeningMonster {
  private brain: BlindMonster;
  private capture = new CapturePermission();
  constructor(home: Pose, seed: number, readonly leftSensor: number, readonly rightSensor: number) {
    integerAt(leftSensor, 'leftSensor', 0, 15); integerAt(rightSensor, 'rightSensor', 0, 15);
    if (leftSensor === rightSensor) throw new Error('Monster ears must use distinct sensors.');
    this.brain = new BlindMonster(home, seed);
  }
  react(input: SensorBlock, ownPose: Pose, routeReply: unknown = null, ownSound = false) {
    const expected = this.brain.snapshot().hearing.expected;
    if (input.firstStep !== expected || input.sensorCount <= Math.max(this.leftSensor, this.rightSensor)) throw new Error('Monster sensor clock/layout mismatch.');
    // Validate and own the whole delivered block before mutating either brain
    // or receipt, including unselected sensors/classes and interval metadata.
    const inbox = new SensorInbox(input.sensorCount, expected, 1); inbox.push(input);
    const block = inbox.take()!;
    if (block.attribution?.components !== 3) throw new Error('Monster fairness requires all three physical source classes.');
    const ear = (sensor: number, playerOnly: boolean) => Float32Array.from({ length: 14 }, (_, k) => {
      const index = k * block.sensorCount + sensor;
      return playerOnly ? block.attribution!.pressure[index * 3]! : block.pressure[index]!;
    });
    const intent = this.brain.update({ firstStep: block.firstStep, pose: ownPose, left: ear(this.leftSensor, false), right: ear(this.rightSensor, false) }, routeReply, ownSound);
    this.capture.observe(intent.hearing, ear(this.leftSensor, true), ear(this.rightSensor, true));
    return intent;
  }
  canCapture(contact: boolean) {
    const state = this.brain.snapshot(), step = state.hearing.expected - 1;
    return this.capture.permits(step, state.mode, state.mode === 'hunt' && step - state.modeStep >= 294, contact);
  }
  snapshot() { return { version: 1 as const, leftSensor: this.leftSensor, rightSensor: this.rightSensor, brain: this.brain.snapshot(), capture: this.capture.snapshot() }; }
  static restore(value: unknown) {
    const s = dataObject(value, 'listener', ['version', 'leftSensor', 'rightSensor', 'brain', 'capture']);
    if (s.version !== 1) throw new Error('Unknown listener checkpoint version.');
    const brain = BlindMonster.restore(s.brain), capture = CapturePermission.restore(s.capture), state = brain.snapshot();
    if (state.hearing.expected + 13 !== capture.snapshot().expected) throw new Error('Listener checkpoint clocks disagree.');
    const restored = new ListeningMonster(state.home, 0, integerAt(s.leftSensor, 'leftSensor', 0, 15), integerAt(s.rightSensor, 'rightSensor', 0, 15));
    restored.brain = brain; restored.capture = capture; return restored;
  }
}
