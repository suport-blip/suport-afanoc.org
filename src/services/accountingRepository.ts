import type { AccountingState } from '../types/accounting';
import { getFirebaseConfig } from './firebaseConfig';

const STORAGE_KEY = 'afanoc_contabilidad_v2';

export interface MultiYearStore {
  activeYear: number;
  years: Record<number, AccountingState>;
}

export interface AccountingRepository {
  mode: 'local' | 'firebase';
  loadStore(initialFactory: () => AccountingState): Promise<MultiYearStore>;
  saveStore(store: MultiYearStore): Promise<void>;
}

class LocalAccountingRepository implements AccountingRepository {
  mode = 'local' as const;

  async loadStore(initialFactory: () => AccountingState): Promise<MultiYearStore> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MultiYearStore;
        if (parsed && typeof parsed.activeYear === 'number' && parsed.years) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn('No se pudo leer localStorage, se inicia histórico vacío:', err);
    }

    const firstYear = initialFactory();
    const store: MultiYearStore = {
      activeYear: firstYear.year,
      years: {
        [firstYear.year]: firstYear,
      },
    };
    await this.saveStore(store);
    return store;
  }

  async saveStore(store: MultiYearStore): Promise<void> {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (err) {
      console.warn('Error al guardar el histórico en localStorage:', err);
    }
  }
}

/**
 * Punto de extensión para conectar Firebase Firestore cuando la aplicación
 * pase a entorno compartido en línea (colección `ejercicios/{year}`).
 */
export function createAccountingRepository(): AccountingRepository {
  const fb = getFirebaseConfig();
  if (fb) {
    console.info('Configuración Firebase detectada para proyecto:', fb.projectId);
  }
  return new LocalAccountingRepository();
}
