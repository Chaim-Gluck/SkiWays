import { useTranslation } from 'react-i18next';
import pinUrl from '../assets/logo-pin.png';

interface Props {
  className?: string;
}

/**
 * SkiWays header lockup: the teardrop-pin ski icon + the "SkiWays" wordmark
 * ("Ways" in the brand blue→green gradient) and the "NAVIGATE THE SLOPES" tagline.
 *
 * The npm package and browser-storage identifiers retain `skiwaze` for compatibility;
 * the wordmark uses the public app and repository name.
 */
export function Logo({ className }: Props) {
  const { t } = useTranslation();
  return (
    <span className={className}>
      <img src={pinUrl} alt="" className="logo-pin" />
      <span className="logo-words">
        <span className="logo-name">
          Ski<span className="logo-accent">Ways</span>
        </span>
        {/* The wordmark is the brand and never translates; the tagline is a sentence, so it does. */}
        <span className="logo-tag">{t('app.tagline')}</span>
      </span>
    </span>
  );
}
