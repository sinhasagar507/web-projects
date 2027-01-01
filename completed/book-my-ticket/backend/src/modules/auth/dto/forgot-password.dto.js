import Joi from "joi";

import BaseDto from "../../../common/dto/base.dto.js";

class ForgotPasswordDto extends BaseDto {
  static segment = "body";

  static schema = Joi.object({
    email: Joi.string().trim().email().lowercase().required(),
  });
}

export default ForgotPasswordDto;
