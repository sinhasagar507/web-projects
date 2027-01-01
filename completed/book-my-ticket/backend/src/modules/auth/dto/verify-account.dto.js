import Joi from "joi";

import BaseDto from "../../../common/dto/base.dto.js";

class VerifyAccountDto extends BaseDto {
  static segment = "query";

  static schema = Joi.object({
    token: Joi.string().trim().min(1).required(),
  });
}

export default VerifyAccountDto;
