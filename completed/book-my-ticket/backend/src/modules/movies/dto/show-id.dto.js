import Joi from "joi";

import BaseDto from "../../../common/dto/base.dto.js";

class ShowIdDto extends BaseDto {
  static segment = "params";

  static schema = Joi.object({
    showId: Joi.string().uuid().required(),
  });
}

export default ShowIdDto;
