import {
  MotorConstrictIcon,
  MotorInflateIcon,
  MotorLinearIcon,
  MotorOscillateIcon,
  MotorPositionIcon,
  MotorRotatorIcon,
  MotorVibratorIcon,
} from "@/components/icons";
import type { VcIcon } from "@/components/icons/makeIcon";
import type { FeVCFeatureType } from "@bindings/FeVCFeatureType";
import type { FeVCToyFeature } from "@bindings/FeVCToyFeature";

/** Icon for each kind of toy feature (motor) */
export const featureIcons: Record<FeVCFeatureType, VcIcon> = {
  Vibrator: MotorVibratorIcon,
  Rotator: MotorRotatorIcon,
  Linear: MotorLinearIcon,
  Oscillate: MotorOscillateIcon,
  Constrict: MotorConstrictIcon,
  Inflate: MotorInflateIcon,
  Position: MotorPositionIcon,
};

/**
 * Friendly name like "Vibrator 1": numbered from 1 among features of the
 * same type, so a toy with one vibrator and one rotator shows
 * "Vibrator 1" and "Rotator 1".
 */
export function featureLabel(features: FeVCToyFeature[], index: number) {
  const feature = features[index];
  const number = features
    .slice(0, index + 1)
    .filter((f) => f.feature_type === feature.feature_type).length;
  return `${feature.feature_type} ${number}`;
}
