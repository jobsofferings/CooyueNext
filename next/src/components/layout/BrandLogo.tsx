import styles from './brand-logo.module.css'

export default function BrandLogo({ inverted = false }: { inverted?: boolean }) {
  return <span className={`${styles.wordmark}${inverted ? ` ${styles.inverted}` : ''}`}>Cooyue</span>
}
