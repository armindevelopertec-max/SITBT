import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ResolverAdendaDto {
  @ApiPropertyOptional({ example: 'Se verificó el acta y la resolución adjunta' })
  @IsString()
  @IsOptional()
  motivoResolucion?: string;
}
