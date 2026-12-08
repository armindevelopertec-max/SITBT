import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegistrarNotaDefinitivaDto {
  @ApiProperty({
    description: 'Nota definitiva del estudiante (0 a 100)',
    minimum: 0,
    maximum: 100,
  })
  @IsInt()
  @Min(0)
  @Max(100)
  notaDefinitiva: number;

  @ApiPropertyOptional({ description: 'Motivo del ajuste manual de la nota' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}
