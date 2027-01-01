import Joi from "joi";

import BaseDto from "../../../common/dto/base.dto.js";

class RegisterDto extends BaseDto {
  static segment = "body";

  static schema = Joi.object({
    name: Joi.string().trim().min(2).max(50).required(),
    email: Joi.string().trim().email().lowercase().required(),
    password: Joi.string()
      .min(8)
      .required()
      .messages({
        "string.min": "Password must contain 8 chars minimum",
      }),
    role: Joi.string().valid("customer", "seller").default("customer"),
  });
}

export default RegisterDto;
