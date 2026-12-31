; 热血格斗传说 (MMC3)。物理偏移从 PRG 起算，.logical 内为 6502 运行时地址。
* = 0
.binary rom,0,$40010
prg = $10
chr = prg + $20000

; X 为角色编号，Y 为该角色使用的手柄。每组 4 字节。
blink = $07ec       ; 编号闪烁倒计时
lock = $07f0        ; 0 解锁，$40 朝右，$c0 朝左
pending = $07f4     ; 等待写入头像上方的图块，0 表示无变化
target = $07f8      ; 0 无目标，$80..$83 为当前追踪的敌方角色
flash_time = 9
hp = $04c2
sprite = $5b        ; bit 7 为朝向
angle = $0482
action = $049e
request = $04ae
player_p = $44
padlock = $47

; Bank 1，回合初始化。原程序用 A = 0 逐个清空动作请求，画头像前一并清空锁定。
* = prg + $7b08
    jsr reset_lock

* = prg + $7d30
.logical $bd30
reset_lock:
    sta request,x
    sta blink,x
    sta lock,x
    sta pending,x
    sta target,x
    rts
.here

; Bank 5，玩家输入。CPU 仍使用原来的决策逻辑。
* = prg + $172d5
    jsr movement

* = prg + $17850
.logical $b850
movement:
    lda $0641
    cmp #1
    bne normal
    lda $0004,y     ; Select 只响应按下的那一帧
    and #$20
    beq check
    lda lock,x
    beq current
    lda #0
    sta lock,x
    sta target,x
    sta blink,x
    lda #player_p
    sta pending,x
    lda action,x    ; 解除时只退出马步
    cmp #$81
    bne normal
    lda #0
    sta action,x
normal:
    jmp $b356
current:
    lda sprite,x
    and #$80
    ora #$40
    sta lock,x
    lda #padlock
    sta pending,x
    tya
    pha
    lda #32         ; 只在按下 Select 开启时优先正前方、同纵深的对手
    jsr choose
    pla
    tay
    jmp move
check:
    lda lock,x
    beq normal
    jsr track
move:
    jsr $b356       ; 先让游戏处理方向和双击，地面移动时才改写动作请求
    lda action,x
    and #$7f
    cmp #$61
    beq ground
    cmp #4
    bcs done
ground:
    lda request,x
    cmp #4          ; 保留双击跑步，起跑时先转向移动方向
    beq sprint
    jsr follow
    jsr apply
    lda request,x
    beq stance
    cmp #3
    bne done
    lda angle,x
    asl a           ; 角度 $00 和 $80 均为纯纵向
    beq done
    lda angle,x
    eor lock,x
    bpl done
    lda action,x    ; 后退只能从待机或马步开始，直接换向时先结束普通行走
    and #$7f
    cmp #3
    bne back
    lda #0
    sta action,x
back:
    lda #$61        ; 电脑人的后退动作
    bne set_action
stance:
    lda action,x
    cmp #$81
    bne pose
    lda #$10
    sta $0442,x     ; 松开方向后刷新马步计时器
pose:
    lda #1
set_action:
    sta request,x
done:
    rts
sprint:
    jmp original

; 目标有效时不因其他人靠近而切换，失效后按原距离重新选人。
track:
    tya
    pha
    lda blink,x
    beq validate
    dec blink,x
validate:
    lda target,x
    bpl nearest
    and #3
    tay
    jsr eliminated
    beq tracked
nearest:
    lda #0
    jsr choose
tracked:
    pla
    tay
    rts
; 评分 = 横向距离 + 纵深距离。首选时纵深计两次，背后另加 32。
distance = $18
best = $1a
penalty = $1c
choose:
    sta penalty
    lda #0
    sta target,x
    lda #$ff
    sta best
    sta best+1
    ldy #0
candidate:
    jsr opponent
    beq next
    jsr eliminated
    bne next
    sec
    lda $006b,y
    sbc $6b,x
    sta distance
    lda $0073,y
    sbc $73,x
    sta distance+1
    pha
    bpl side
    sec
    lda #0
    sbc distance
    sta distance
    lda #0
    sbc distance+1
    sta distance+1
side:
    pla
    eor lock,x
    bpl depth
    lda distance
    ora distance+1
    beq depth        ; 横坐标相同，没有前后之分
    lda penalty
    jsr add_score
depth:
    sec
    lda $0083,y
    sbc $83,x
    bcs add_depth
    eor #$ff
    adc #1
add_depth:
    pha
    jsr add_score
    lda penalty
    beq once
    pla
    jsr add_score
    jmp compare
once:
    pla
compare:
    lda distance
    cmp best
    lda distance+1
    sbc best+1
    bcs next
    lda distance
    sta best
    lda distance+1
    sta best+1
    tya
    ora #$80
    sta target,x
    lda #flash_time
    sta blink,x
next:
    iny
    cpy #4
    bcs selected
    jmp candidate
selected:
    rts
add_score:
    clc
    adc distance
    sta distance
    bcc selected
    inc distance+1
    rts

; 仅在地面移动判定时调整朝向，保留出招和跳跃中的方向。
follow:
    lda target,x
    bpl keep
    tya
    pha              ; 保存手柄编号
    lda target,x
    and #3
    tay

    ; 16 位场地横坐标相减。差值在 -4 到 +4 像素间时保持朝向。
    sec
    lda $006b,y
    sbc $6b,x
    pha
    lda $0073,y
    sbc $73,x
    tay              ; Y 暂存高字节，A 取回低字节
    pla
    cpy #0
    beq nearby_right
    cpy #$ff
    bne far
    cmp #$fc
    bcs finish
left:
    lda #$c0
    bne turn
far:
    tya
    bmi left
    bpl right
nearby_right:
    cmp #5
    bcc finish
right:
    lda #$40
turn:
    sta lock,x
finish:
    pla
    tay
keep:
    rts
.here

; Bank 6，伤害结算时记下最近打中的敌方角色。空血仍可受击，两处 SBC $18 的操作数都是本次伤害值。
; 普通攻击由 X 指向受击者，$21 保存出招者。反击分支恰好相反。
* = prg + $18ee5
    jsr damage
* = prg + $189e8
    jsr counter

* = prg + $1bbe0
.logical $bbe0
; 两处原写入点后都会重新加载 A，普通攻击返回前也会从 $21 恢复 Y。
damage:
    sta hp,x         ; 保留原来的扣血操作
    ldy $21
    cpy #4
    bcs missed
    txa
    pha
    tay
    ldx $21
    jsr hit
    pla
    tax
    rts
counter:
    sta hp,y
hit:                 ; 统一为 X 出招、Y 受击
    lda $18
    beq missed
    jsr opponent
    beq missed
    lda lock,x
    beq missed
    jsr eliminated
    bne missed
    tya
    ora #$80
    cmp target,x
    beq missed
    sta target,x
    lda #flash_time
    sta blink,x
missed:
    rts
.here

; Bank 5 选人和 Bank 6 命中共用原版 $85de 的分组规则。Z=1 排除该角色。
* = prg + $1fde2
.logical $fde2
opponent:
    lda $0645
    cmp #2
    txa
    eor seats,y
    bcs practice     ; 练习只排除自己
    and #2           ; 闯关排除同队，1P/2P 对 3P/4P
practice:
    rts
seats:
    .byte 0,1,2,3
; 原版 $aa7c 设置出局位，$8036 用它检查目标。空血不等于出局。
eliminated:
    lda $04a2,y
    and #$40
    rts
.cerror * > $fe07, "敌我判断超出固定 bank 空闲区"
.here

; 固定 bank，走路、出拳、踢腿、跳跃共用转身逻辑。
* = prg + $1cf62
    jmp facing
* = prg + $1f487
    jsr hud

* = prg + $1ff80
.logical $ff80
facing:
    lda $0641
    cmp #1
    bne original
    lda $04a2,x
    bmi original    ; CPU
    lda action,x
    and #$7f
    cmp #4
    beq original    ; 跑动期间沿用游戏朝向，停下后由 ground 恢复锁定
    cmp #$39        ; 举人站立和搬运时允许转身，投掷沿用出手时的朝向
    beq original
    cmp #$3b
    beq original
    lda lock,x
    bne apply
original:
    lda angle,x
    jmp $cf65
apply:
    lda sprite,x    ; 仅更新朝向位，保留动画帧和实际移动方向
    eor lock,x
    and #$80
    eor sprite,x
    sta sprite,x
    rts

; 在 NMI 中先写标记，避免原版批量更新后写入过晚。每帧最多写一个玩家标记。
hud:
    lda $0641
    cmp #1
    bne update_tiles
    lda $0642
    cmp #2
    bne update_tiles
    ldx #3
scan:
    lda pending,x
    bne paint
    dex
    bpl scan
update_tiles:
    jmp $c2df
paint:
    bit $2002
    ldy #$23
    sty $2006
    ldy positions,x
    sty $2006
    sta $2007
    lda #0
    sta pending,x
    beq update_tiles
positions:
    .byte $22,$29,$32,$39   ; 1P 至 4P 的 P，保留数字
.cerror * > $fff1, "固定 bank 空间不足"
.here

; 头像使用的 CHR 页中原本空闲的图块。白色锁梁、橙色锁身、原有的下划线。
* = chr + 104 * $400 + padlock * 16
    .byte %00111000,%01000100,%01000100,%11111110,%11000110,%11101110,%11111110,%00000000
    .byte %00000000,%00000000,%00000000,%11111110,%11000110,%11101110,%11111110,%11111110

; Bank 2，在游戏画完角色、清空剩余 OAM 之前追加编号。每人最多一个精灵。
* = prg + $1ccc5
    jsr labels

* = prg + $bec2
.logical $bec2
tops = $18          ; 原精灵绘制函数用完的临时区
variant = $1c
owner = $1d
victim = $1e
labels:
    ldx $03ff
    lda $0641
    cmp #1
    bne no_labels
    lda $0642
    cmp #2
    bne no_labels
    lda $51
    cmp #$40
    bcs no_labels
    lda target
    ora target+1
    ora target+2
    ora target+3
    bpl no_labels
    lda #$ff
    ldy #3
clear_tops:
    sta tops,y
    dey
    bpl clear_tops
    lda #0
    sta variant
    tay
    ; 从本帧可见精灵中找每个角色的最高点，跳跃和倒地也能跟随。
inspect:
    lda $0201,y
    cmp #$1c
    bcc row
    cmp #$20
    bcs row
    lda #4
    sta variant
row:
    lda $0201,y
    and #$3f
    cmp #$3f        ; 跳跃时的地面阴影
    beq next_row
    lda $0201,y
    asl a
    rol a
    rol a
    and #3
    tax
    lda $0200,y
    cmp tops,x
    bcs next_row
    sta tops,x
next_row:
    iny
    iny
    iny
    iny
    cpy $03ff
    bcc inspect
    ldx $03ff
    lda #0
    sta owner
    beq next_owner
no_labels:
    rts
bypass:
    jmp skip
next_owner:
    cpx #$fc
    bcs no_labels
    ldy owner
    lda blink,y      ; 倒数到 7、6 和 3、2 时隐藏，归零后常亮
    and #2
    bne bypass
    lda $04a2,y
    and #$c0
    bne bypass
    lda target,y
    bpl bypass
    and #3
    sta victim
    tay
    jsr eliminated
    bne skip
    lda $0419,y
    bne skip
    lda tops,y
    cmp #10
    bcc skip
    cmp #$b9
    bcs skip
    sec
    sbc #10
    sta $0200,x
    lda $0411,y
    cmp #12
    bcc skip
    cmp #245
    bcs skip
    sec
    sbc #4
    sta $0203,x
    ; 每个同目标的小编号让自己右移 4 像素，大编号让自己左移 4 像素。
    ldy #3
peers:
    lda target,y
    eor #$80
    cmp victim
    bne advance
    jsr eliminated
    bne advance
    cpy owner
    beq advance
    lda $0203,x
    bcc prior
    sbc #4
    jmp shifted
prior:
    adc #4
shifted:
    sta $0203,x
advance:
    dey
    bpl peers
    lda owner
    ora variant
    tay
    lda digits,y
    sta $0201,x
    lda #0
    sta $0202,x
    txa
    clc
    adc #4
    tax
    cpx #$fc        ; 给原清理循环留一个槽，避免索引回绕
    bcs mapped
skip:
    inc owner
    lda owner
    cmp #4
    bcs mapped
    jmp next_owner
mapped:
    cpx $03ff
    beq no_change
    lda variant
    beq first_set
    lda #$40
first_set:
    ora #$80
    ora $51
    sta $51
no_change:
    rts
digits:
    .byte slots
.cerror * > $bfff, "精灵绘制代码超出 bank 2"
.here

; MMC3 的后 128 KB CHR 存放两组精灵页副本。第一组的 $1c..$1f 如被
; 当前帧使用，就换用第二组。两组位置经原版角色动画表核对，互不冲突。
* = 5
.byte 32
* = chr + $20000
.binary rom,chr,$10000
.binary rom,chr,$10000
.for page in range(128)
    .for n in range(4)
        * = chr + $20000 + page * $400 + slots[(page >> 6)*4+n]*16
        .for line in numbers[n]
            .byte $7e ^ (n < 2 ? line : 0)
        .endfor
        .byte numbers[n]
    .endfor
.endfor
slots = [$1c,$1d,$1e,$1f,$10,$11,$14,$18]
numbers = [[0,$18,$38,$18,$18,$18,$3c,0], [0,$3c,$04,$1c,$20,$20,$3c,0], [0,$3c,$04,$1c,$04,$04,$3c,0], [0,$24,$24,$24,$3c,$04,$04,0]]
