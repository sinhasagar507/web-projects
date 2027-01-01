import Joi from "joi";

const defaultJoiOptions = Object.freeze({
  abortEarly: false,
  allowUnknown: false,
  convert: true,
});

class BaseDto {
  static segment = "body";

  static schema = Joi.object({});

  static get options() {
    return defaultJoiOptions;
  }

  static validate(value) {
    return this.schema.validate(value, this.options);
  }
}

export default BaseDto;

export { defaultJoiOptions };
