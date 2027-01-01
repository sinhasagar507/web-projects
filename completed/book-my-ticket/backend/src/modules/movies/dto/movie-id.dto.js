import Joi from "joi";

import BaseDto from "../../../common/dto/base.dto.js";

class MovieIdDto extends BaseDto {
  static segment = "params";

  static schema = Joi.object({
    movieId: Joi.string().trim().min(2).max(80).required(),
  });
}

export default MovieIdDto;
