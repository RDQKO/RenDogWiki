import styles from './homeAtmosphere.module.css';

/** Existing falling leaves and rising fireflies, shared by both theme layers. */
export default function HomeAtmosphere() {
  return <div className={styles.atmosphere} data-home-atmosphere="true" aria-hidden="true">
    {Array.from({ length: 14 }, (_, index) => <span key={index}
      className={styles.springLeaf} data-home-particle="true" />)}
  </div>;
}
