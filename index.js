export default class Macina {
  static #signature = Symbol("macina/signature");

  #model;
  #main;
  #controller;
  #code;
  #cache = new WeakMap();

  get model() {
    return this.#model;
  }

  get main() {
    return this.#main;
  }

  get controller() {
    return this.#controller;
  }

  constructor(
    model = {},
    signature = this.constructor.#signature,
    details = { main: this, code: new Map() }
  ) {
    if (typeof model !== "object" || model === null) {
      throw new TypeError(
        `Macina.prototype.constructor: Expected "model" to be any non-null object; got ${model === null ? "null" : typeof model}.`
      );
    }

    this.#model = model;

    if (signature !== this.constructor.#signature) {
      throw new RangeError(
        "Macina.prototype.constructor: Invalid internal signature. Construct Macina with only the optional model argument; nested macinas are created internally."
      );
    }

    if (!(details.main instanceof this.constructor)) {
      throw new TypeError(
        `Macina.prototype.constructor: Invalid details.main; expected a Macina instance, got ${details.main === null ? "null" : typeof details.main}.`
      );
    }

    this.#main = details.main;

    if (
      details.controller !== undefined &&
      !(details.controller instanceof this.constructor)
    ) {
      throw new TypeError(
        `Macina.prototype.constructor: Invalid details.controller; expected a Macina instance or undefined, got ${details.controller === null ? "null" : typeof details.controller}.`
      );
    }

    this.#controller = details.controller;
    this.#code = details.code;
  }

  control(...input) {
    return this.#control(
      new this.constructor.#View({
        macina: this,
        input,
      })
    );
  }

  #control(view) {
    const { input, index, locator } = view;
    const pointer = index < input.length ? this.#pointer(locator) : undefined;
    const resource = pointer !== undefined ? this.#model[pointer] : undefined;

    if (pointer === undefined || resource === undefined) {
      const directorCode = this.code("director");
      const directorPointer = this.#pointer(directorCode);
      const directorResource = this.#model[directorPointer];

      if (locator === directorCode || typeof directorResource !== "function") {
        const indexLabel = `index ${index}/${input.length}`;
        const inputPreview = input
          .map((d) =>
            typeof d === "symbol"
              ? `Symbol(${String(this.code(d) ?? d.description ?? "?")})`
              : String(d)
          )
          .join(" -> ");

        const error = new ReferenceError(
          index >= input.length
            ? `Macina.prototype.control: Reached the end of the input (${indexLabel}) but no further resource exists and no usable director is defined. Expected model to provide a function at pointer ${directorPointer}. View: [${inputPreview}]`
            : `Macina.prototype.control: No resource found for locator at ${indexLabel}. Locator: ${
                typeof locator === "symbol"
                  ? `Symbol(${String(this.code(locator) ?? locator.description ?? "?")})`
                  : String(locator)
              }. Resolved pointer: ${String(pointer)}. If you intended a fallback, define a "director" function at pointer ${directorPointer}. View: [${inputPreview}]`
        );

        Object.defineProperty(error, "view", {
          value: view,
          enumerable: true,
        });

        throw error;
      }

      view.spliceCue(directorCode);
      return this.#control(view);
    }

    const order = Object.defineProperties(
      {},
      {
        macina: { value: this, enumerable: true },
        index: { value: index, enumerable: true },
        locator: { value: locator, enumerable: true },
        pointer: { value: pointer, enumerable: true },
        resource: { value: resource, enumerable: true },
      }
    );

    view.trace.push(order);
    view.currentOrder = order;

    let resolution;

    switch (typeof order.resource) {
      case "object": {
        if (order.resource === null) {
          resolution = null;
          break;
        }

        if (!this.#cache.has(order.resource)) {
          this.#cache.set(
            order.resource,
            new this.constructor(order.resource, this.constructor.#signature, {
              main: this.#main,
              controller: this,
              code: this.#code,
            })
          );
        }

        resolution = this.#cache.get(order.resource).#control(view.next());
        break;
      }

      case "function": {
        resolution = order.resource.call(
          this.#model,
          view,
          ...input.slice(index + 1)
        );
        break;
      }

      default: {
        resolution = order.resource;
      }
    }

    Object.defineProperty(order, "resolution", {
      value: resolution,
      enumerable: true,
    });

    Object.freeze(order);

    return view;
  }

  code(locator) {
    if (typeof locator === "symbol") {
      return this.#code.get(locator);
    }

    if (typeof locator !== "string" && typeof locator !== "number") {
      throw new TypeError(
        `Macina.prototype.code: Expected locator to be a string, number, or symbol; got ${typeof locator}:${String(locator)}.`
      );
    }

    if (!this.#code.has(locator)) {
      const code = Symbol(locator);

      this.#code.set(locator, code);
      this.#code.set(code, locator);
    }

    return this.#code.get(locator);
  }

  #pointer(locator) {
    if (
      typeof locator !== "string" &&
      typeof locator !== "number" &&
      typeof locator !== "symbol"
    ) {
      throw new TypeError(
        `Macina.prototype.#pointer: Expected locator to be a string, number, or symbol; got ${typeof locator}:${String(locator)}.`
      );
    }

    if (typeof locator === "symbol") {
      const code = this.code(locator);

      if (code === undefined) {
        throw new ReferenceError(
          `Macina.prototype.#pointer: Unknown symbol locator; no matching code found. Make sure the symbol was produced by Macina#code(...) from the same main instance. Symbol description: ${String(locator.description ?? "(none)")}.`
        );
      }

      return "$_" + code;
    }

    return "$" + locator;
  }

  static #View = class View {
    #macina;
    #trace = [];
    #index = 0;
    #input;
    #query;
    #path = [];

    constructor(details) {
      const { macina, input } = details;
      this.#macina = macina;
      this.#input = input;
      this.#query = [...input];
    }

    get index() {
      return this.#index;
    }

    get input() {
      return [...this.#input];
    }

    get locator() {
      return this.#query[0];
    }

    get trace() {
      return [...this.#trace];
    }

    get currentOrder() {
      return this.#trace[this.#index - 1];
    }

    set currentOrder(order) {
      if (order) this.#trace[this.#index - 1] = order;
    }

    get order() {
      return this.#trace[this.#index];
    }

    get macina() {
      return this.currentOrder?.macina || this.#macina;
    }

    next() {
      const view = this;
      view.#path.push(view.#query.shift());
      view.#index++;
      return view;
    }

    spliceCue(locator) {
      this.#input.splice(this.#index, 0, locator);
      this.#query.unshift(locator);
      return this;
    }
  };
}
