// Router mínimo sin dependencias: rutas tipo '/api/compras/:id'.
export class Router {
  #rutas = [];

  agregar(metodo, patron, manejador) {
    const nombres = [];
    const regex = new RegExp('^' + patron.replace(/:(\w+)/g, (_, n) => { nombres.push(n); return '([^/]+)'; }) + '$');
    this.#rutas.push({ metodo, regex, nombres, manejador });
    return this;
  }

  get(p, fn) { return this.agregar('GET', p, fn); }
  post(p, fn) { return this.agregar('POST', p, fn); }
  delete(p, fn) { return this.agregar('DELETE', p, fn); }

  /** Devuelve { manejador, params } o null. Si la ruta existe con otro método, { metodoInvalido: true }. */
  buscar(metodo, ruta) {
    let otroMetodo = false;
    for (const r of this.#rutas) {
      const m = ruta.match(r.regex);
      if (!m) continue;
      if (r.metodo !== metodo) { otroMetodo = true; continue; }
      const params = Object.fromEntries(r.nombres.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
      return { manejador: r.manejador, params };
    }
    return otroMetodo ? { metodoInvalido: true } : null;
  }
}
