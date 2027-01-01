import Joi from "joi";

import BaseDto from "../../../common/dto/base.dto.js";

class ResetPasswordDto extends BaseDto {
  static segment = "body";

  static schema = Joi.object({
    token: Joi.string().trim().min(1).required(),
    newPassword: Joi.string()
      .min(8)
      .required()
      .messages({
        "string.min": "Password must contain 8 chars minimum",
      }),
  });
}

export default ResetPasswordDto;
